# Combat UX and UI: one quiet instrument for every fight

2026-12-17. The owner, today, of the lanes that build the fights: “Whoever is working on destruction and fighting and whatever make sure they have a cloud session in depth with fable to make a UX and UI that's highly performant and combat looks like a modern game not form 2000s and isn't cluttered.” And of every lane: “everything must be photorealistic and AAA style”.

His earlier words bind it too. Of the lock-on, 15 December: “I really dont like the lock on gui and visuals and stuff improve all aspects of it”, “not like a 50 year old game”. Of the HUD’s character, 7 December: “make sure the things within the GUI like radar and stuff follow the theme, also make it better and more unique instead of a basic squared rectangle … put more thought to the designs.” The quiet HUD’s design of 18 November records his ask for a HUD that is clean and minimal, with things that go away and come back, the same on both maps. And the picture’s standard (`docs/health/GRAPHICS.md`, “The HUD”): the screen is about 95% picture, what is on it is thin and quiet, and where the world can show a thing it is shown there.

This is the design for everything a player sees, hears and feels that is not the world itself, in every kind of fight on the site: ship against ship (the universe map and the galaxy), capital ships and their hangars, a ship being hurt and dying, and sabers on foot. It changes no rule of any fight. It builds on [the flight sight](2026-12-15-lock-on-and-flight-sight-design.md), whose language it makes the whole interface’s, and on [the quiet HUD](2026-11-18-quiet-hud-design.md), whose coming and going it finishes.

## 1. What is wrong today

The audit with its pictures is on the coordination issue (#3001, comment 7797857298): eight frames from the owner’s RTX 5090 at Ultra (the desktop’s run 49920395218) and four in software GL. The count of each screen is in [the evidence](../evidence/combat-ui/README.md), made by `scripts/combat-ui-shots.mjs`.

| | fault | where |
| --- | --- | --- |
| A1 | **Seven framed boxes along the foot of a fight**, laid over your own ship and, from the seat, over the cockpit’s own working screens, radar over radar. The picked ship’s tag is cut off under the strip. | `runtime/hud/flight/quiet.css`, `runtime/hud/cluster.css`, `universe/frames.css` |
| A2 | **The middle of the screen carries the navigation.** The star under the nose keeps its ring and tag at the reticle through a fight, beside the pick’s; a line of help lies across your ship while the radio calls a warning. | `runtime/hud/flight/frame.js`’s way to go, the map’s hint |
| A3 | **Four interfaces, no one language**: the map’s (dashed frames, a sans and a mono), the galaxy’s (solid boxes, a condensed face in capitals, a banner), the Destroyer’s (11 px capitals at an opacity of 0.62 and 0.45, bare), the gunner’s. Eight colours on one screen. | the four sheets |
| A4 | **Everything is told in words and key caps**: “Laser cannons · R or 1 2 3”, “Force · Ready”, “SPD 56”, “Kills 2”, four letters in circles for four systems; at the helm, nine bindings in one line and six attacks as words. | `Arms.jsx`, `Powers.jsx`, `FlightHud.jsx`, `Interior.jsx` |
| A5 | **A hit recolours the whole film** red (`post.hit`), and the shake of a hit is a number written by hand at 37 places in the map’s scene and 20 in the galaxy’s. | `universe/scene.js`, `galaxy/scene.js`, `universe/post.js` |
| A6 | **Nothing is felt in the hand and no key can be changed.** No rumble in any ship or capital fight; no remapping; no setting for shake, flash, the HUD’s size or its contrast. | — |
| A7 | **A tablet’s fight holds fifteen buttons and seven panels or tags** in the galaxy. | `quiet.css`, the galaxy’s war lines |
| A8 | **Sabers on foot have no interface.** Nothing draws the Seven Forms rules on `main`. | — |
| A9 | **Its cost was never measured.** A `filter` on almost every mark, rings as a conic gradient under a mask, the whole HUD under `zoom` above 1080p, a React state set from the scene at the Destroyer’s stations. The numbers are in [the cost’s evidence](../evidence/combat-ui/2026-12-17-hud-cost.md). | the sheets, `Interior.jsx` |

What is right and stays: the sight itself (one line, one unit, shape before colour, marks in the scene at the target’s depth); numbers through refs; the Destroyer’s own consoles and the cockpit’s own screens; the faces the rules offer.

## 2. What was learnt from, and the limit

Principles only. No shape, layout, icon, sound or name of any game is copied, and no still of one is in the repository (the limit of [the genre note](../../research/2026-12-15-space-combat-genre.md) holds).

| studied | what it does well | what this design takes, built its own way |
| --- | --- | --- |
| Armored Core VI | everything a pilot needs mid-fight rings the reticle; the enemy’s stagger is told at the lock | state at the sight, shown on change (§4.2) |
| Star Wars: Squadrons | the cockpit’s own instruments are the interface, and it can be flown on them alone | from the seat, the cockpit’s screens carry the state (§4.9) |
| Elite Dangerous | your own ship’s figure ringed by its shields; contacts on a disc with you at its middle | the plot (§4.3) |
| Ace Combat 7 | a warning climbs in steps, by ear as much as by eye; a lost target is kept by one arrow | warnings in steps and in two channels (§3.8, §5) |
| Star Wars Jedi: Survivor | almost nothing on screen in a duel; an opponent’s guard is shown at the opponent; a strike that cannot be blocked is told on the body | the duel at the fighters (§7) |
| Sekiro | one meter tells the whole duel and is drawn about its own middle; one sign for the strike that cannot be blocked | the guard’s line (§7.1) |
| Ghost of Tsushima | the interface is there for a fight and gone after it | presence (§3.2) |
| God of War Ragnarök | an attacker out of the picture is marked round the hero; a whole page of settings for sight, hearing and hands | the mark for what comes from behind (§4.6, §7.4); the page (§10) |
| The Last of Us Part II | remapping, contrast and motion as first-class settings | §9, §10 |
| Returnal | the controller is a channel of information, not a buzz | rumble by kind and weight (§5) |
| Sea of Thieves | a ship’s state is read from the ship and its stations, not from a panel | the Destroyer’s own glass (§6.2) |
| Helldivers 2 | a count is shown when it changes or is asked for | on change (§3.2) |

## 3. The language

One instrument, drawn by one hand, in every fight. The flight sight’s tokens (`--sight-u`, `--sight-line`, `--sight-ink`, `--sight-keel`, the accent `--hot`, `--sight-warn`, `--sight-amber`, `--hud-friend`) become the fight’s.

**3.1 Five places, in order.** A thing is shown at the first of these that can carry it.

1. **On the thing itself, in the world**: a target’s shields flaring and its hull smoking, an opponent’s body and blade, the Destroyer’s own consoles, the cockpit’s own screens.
2. **On you**: your ship’s plating and shields, your own figure.
3. **At the sight**: only what must be read without moving the eye.
4. **At the edge**: a direction, never a sentence.
5. **At the flanks of the foot**: two small instruments either side of your ship, for what has no home in the world. Never under the ship, never in a corner.

The corners are empty in a fight but for the way out (the `Esc` chip, at rest).

**3.2 Presence.** `runtime/hud/presence.js` grows from three flags to one state from a closed list, and every part names the least state it shows in, in one tested table. No part decides for itself.

| state | when | what is out |
| --- | --- | --- |
| `calm` | nothing after you, nothing picked | the reticle at rest, navigation (the star under the nose, the jump’s mark, the way to go), the plot as a ghost |
| `alert` | a hostile in range or a pick held | the pick’s mark and tag, the plot, the powers at rest |
| `fight` | a shot by you or at you in the last 6 s | all the fight needs; **navigation, help, the hold, the view switch and the crew’s faces give way** |
| `critical` | shields under 35%, a system out, or a missile on you | the same, with the one warning; nothing is added |
| `down` | your ship or you are lost | nothing |

A part comes in over 150 ms and leaves over 400 ms. `fight` falls to `alert` after 6 s and `alert` to `calm` after 2 s, as now.

**3.3 The clutter budget**, held by the count (`scripts/combat-ui-shots.mjs --check`), in `fight` at 1920 × 1080 with keys or a controller: no framed panel; at most 6 words on screen beside a crew’s line; at most 1 key cap; at most 4 colours (§3.6); 2 type sizes; at most 1 corner holding anything; the middle half of the screen holding only the sight. By touch the controls are allowed their room and are counted apart: at most 8.

**3.4 Line and gap.** Every mark is the sight’s line (`--sight-line`, round-ended) over its keel. Nothing is filled but a meter’s own stroke. No box, no glass, no gradient, no glow but the locked missile’s. A word over the picture carries the keel as a 1 px dark edge (a `text-shadow` with no blur, never a `filter`), which is the shadow UI rule 5 allows; a sheet (the menu) keeps the house glass.

**3.5 Type.** One family, the house sans, at two sizes: the HUD’s label (12 px) for a tag and a line, its prompt (16 px) for a prompt and a warning’s word, each times the HUD’s scale. Sentence case, no letter-spacing, capitals only on a key cap. Figures are the same face’s tabular figures (the house mono only if the sans proves to have none). **Three numbers survive a fight**: the pick’s range, a countdown while one runs, a count of heavy rounds as pips. Speed, kills and per cents are shown as shape or not at all.

**3.6 Colour.** Four roles and no others: the ink (white at 0.86), the accent (the ship’s or the fighter’s own: `--hot`, a blade’s colour), the warning (`--sight-warn`, with `--sight-amber` for its lesser) and the friend’s green. State is told by shape first and colour second, as the sight does.

**3.7 The character stays, quietly.** A skin (`universe/hudSkin.js`) gives a fight three things: its accent, the cut of its sight (each ship’s own reticle, as the gunner’s stations already have) and its radar’s face. Its frames (`frames.css`) dress the calm panels and the menu, as they do now, and no instrument of a fight wears one. **For the owner to rule** (§14, O1).

**3.8 Two channels.** Whatever matters is told in at least two of: a shape on screen, a sound, the hand (rumble), the world (light, the camera). Never by colour alone, never by the screen alone.

**3.9 In the lens or on the glass.** The sight’s marks are drawn in the scene, under the film, as now. A warning and every word are on the overlay: a warning is never dimmed by the film nor hidden by your own hull.

**3.10 Motion.** A state changes in 150 ms by the property that draws it. Nothing loops but the one warning. With motion reduced every change is a cut, and §8’s shake, kick and swing are off.

## 4. Flight, on both maps

One sheet for the universe and the galaxy: the galaxy’s own boxes and face go.

**4.1 The sight** is kept as designed on 15 December. Three changes: navigation gives way in `fight` (§3.2; `J` still jumps); at most one tag stands within 80 u of the reticle, the pick’s; and while the lead lies more than 24 u from the pick’s mark a hairline joins them, so the pip’s two halves never read as a stray mark.

**4.2 The ring of a hit is your shields.** The arc toward a hit stays (66 u). With it, for 1.5 s, the rest of the ring is drawn faint to the share of shields left. Under 35% that share stays on, in the warning’s colour. At nought the ring is broken into dashes. A hit on the hull, shields gone, doubles the arc. So one mark says where it came from, how much is left and whether it got through, by shape.

**4.3 The plot**, at the left flank: a disc of 40 u with you at its middle. Round the middle, your own hull as five strokes in the ship’s own frame (the guns ahead, a wing either side, the engines astern, the shield generator at the heart: `shipDamage.js`’s four systems where they are), each sound in ink, dashed in amber under 0.6, crossed in red under 0.25 (the lamps’ rule, kept), and gone if the part is lost. Round that, a ring that is the shields’ share (the same share as §4.2). Round that, the radar: contacts by the sight’s side shapes, the skin’s face in the sight’s line and ink, no word and no number. It replaces the shields’ bar, the four lettered lamps and the radar’s box. In `calm` and whole, only the radar’s ghost is drawn. It is one small canvas, redrawn on a change and at most twenty times a second.

**4.4 The powers**, at the right flank: a glyph each, no tile. A ring round it grows as it charges or cools and is whole when ready (the missile lock’s grammar); the glyph is ink when ready, the accent while on, dim while cooling. A refused press nudges the glyph once and says why in the caution line for 1.5 s. Its key cap shows until that power has been used three times, and for 5 s when the hand changes. Gone in `calm`.

**4.5 The guns.** The line in hand is named once, under the reticle, for 1.2 s when it changes. Heavy rounds are pips under the reticle while that line is in hand. Heat, where a line has it, is an arc inside the reticle’s ring that closes as it locks. No block, no key caps.

**4.6 On your tail.** A foe sat behind you inside the rules’ own cone is a small mark under your ship, amber once it has earned its hits (`pilot.js`’s `earnedHit`). The pick keeps its one chevron at the edge. No other arrows.

**4.7 Two lines of words, and no third.** The **caution line**, 76 px under the reticle: one warning at a time by weight, a shape before its word, with what to do (“Missile · boost away”, “Shields down”, “Engines hit”). The **voice line**, top left: who speaks, in the accent, and their line, as a caption with the keel; no card, and no face in `fight`. Help never shows above `calm`.

**4.8 The throttle** is shown only while it changes, while a boost burns and for 2 s after: a short arc to the right of the reticle’s ring with a notch at the best-turn band and the set mark. No number.

**4.9 From the seat** the flanks’ instruments are not drawn on the overlay: the cockpit’s own screens carry the plot and the powers, and its lamps already carry the alarm (`cockpit/rig.js`). Until the cockpits’ screens are fed (§13, piece 8) the flanks draw as from behind.

**4.10 What leaves a fight’s screen**: the hold’s panel (a 2 s note when something is taken, and the menu), the view switch and the site’s chrome (the menu), kills (the reticle’s kill mark, and the menu’s record), the speed’s figure, the jump’s pill and the star’s tag (`calm`), the height’s strip (`calm`, on a change), the law’s words (its stars stay).

**4.11 A battle’s lines** (the galaxy’s war, a capital engagement) are one caption, top centre: the objective in two or three words with a hairline of its progress, a clock’s figures only inside its last minute. The objective itself is marked in the world, on the thing, with the pick’s corners at a part’s size.

**4.12 By touch.** The left thumb’s stick appears where it lands. The right thumb’s grid holds at most eight: Fire, Boost, Target, the powers, the line in hand, and the nose’s rocker. Each is a ring of line with a glyph, at the kit’s sizes (76, 64, 52), no fill and no frame. The top row is the menu alone. The plot sits over the left thumb’s reach.

## 5. Being hit, crippled and lost

The ship lanes draw the wound in the world. This is what the pilot is told and feels. Each row is driven by one event from the rules with its `weight` (0 to 1), through one tested table (`src/lib/feel/`, new, feeding `src/lib/three/feel.js`): nothing below is a number in a scene file.

| event | at the sight | the camera | the hand | the film |
| --- | --- | --- | --- | --- |
| shields struck | the ring’s arc and share (§4.2) | a kick of 0.15° × weight toward the hit | a light 40 ms | nothing |
| hull struck | the arc doubled | a kick of 0.4° × weight, shake by weight | a heavy 80 ms | the lens answers for 80 ms (exposure down 0.15 EV, the fringe it has now); **no red** |
| a system hurt or out | its stroke on the plot; the caution line | — | a low 1 s once out | — |
| shields gone | the ring broken; the caution line | — | two pulses | — |
| `critical` | the plot in the warning’s colour | — | — | the picture’s own vignette draws in 0.06; the sound closes in (the sounds lane’s) |
| a missile on you | its mark, the caution line, as now | — | a pulse in time with the warble | — |
| a blast near you | — | shake by size and distance | by size and distance | — |
| your shot lands | the ticks; on shields they are short arcs, on a hull straight | — | a 15 ms tick, optional | — |
| a kill | the ring of eight | the pause of a kill, longer by the target’s mass | a firm 60 ms | — |
| you are lost | everything off in 150 ms; who did it, marked and named, for 2 s | lets go of the seat and holds on the wreck at 1.6 times the chase’s distance, drifting; time at half for 0.6 s | a long fall-off | no banner; when the rules allow, one prompt to fly again |

The red wash (`post.hit`’s tint) goes. Both scenes’ hand-set shakes become calls on the table.

## 6. Capital ships and their hangars

**6.1 Flown on the map**, the Destroyer wears the flight’s instruments at her own scale. The plot’s middle is her plan in sections and systems (the capital lane’s read-only module). The heavy attacks are the powers’ row. On a picked capital ship the parts wear the pick’s corners, one at a time; ticks on the pick’s ring count the batteries that bear.

**6.2 At a station, the ship’s own glass comes first.** The bridge’s consoles and the battery deck’s screens show the ship’s systems, the batteries and the bay; the capital lane draws them and this design says what they print (§12). The screen adds only what the room cannot:

- **The helm**: at the foot’s middle (no ship is in the way on a bridge) an arc with two ticks, the turn ordered and the turn she is making, and a telegraph of five ticks for the engines. A figure for speed only while it changes. The line of nine bindings goes: a station teaches one control at a time, the first time, in the caution line’s place, and the guide holds the rest.
- **The heavy attacks**: the powers’ row with its rings; a number key under each until it has been used.
- **A battery’s seat**: the sight’s family. The reticle is the gun’s lay; the lead is the pick’s ring closing to the bolt’s flight time; heat is the arc inside the ring; reload is the ring drawn round again. The edge of the arc is a hairline bracket when the lay is within 10° of it; a blocked gun is a bar across the reticle.
- **The fighter**: the flight’s instruments, unchanged. Coming home, the bay’s approach is drawn in the world: three rings in the mouth, each in ink when its test passes (speed, the axis, the cone) and in the warning’s colour when it does not. No words.
- **A hit on her** is felt through §5’s table: the deck’s kick and the alarm are the room’s, and the caution line says what was lost.

## 7. Sabers on foot

New, from the saber lane’s contract (#3282, section 8, read through `src/lib/combat/sevenFormsHud.js`). The eye is on the opponent, so that is where the fight is told.

**7.1 At the opponent you face**: the lock, four small corners at the chest (the pick’s, 9 u). Over its head, its guard as one line of 48 u that shortens toward its middle as the guard wears; broken, the line parts into two dashes and the finisher’s mark stands at the chest with its key. Under the guard, a hairline of health once it has lost any. A tough foe’s guard is a double line.

**7.2 At you**, at the left flank, where your figure stands: three lines of 96 u. Health is always there in `alert` and above. The Force shows while it is not full or is being spent, ticked at a push’s cost. The guard and stamina show only while they are short. Your stance is a glyph beside them, named in the caution line for 1.2 s when it changes.

**7.3 The accent is your blade’s colour.**

**7.4 A tell** is the body’s and the blade’s (the saber lane’s). The screen adds two things. A strike that cannot be blocked turns the lock’s corners into the warning’s diamond for the length of its tell, with a cue by ear and hand. A strike from behind, whose body is out of the picture, is a mark at the edge on its bearing. Both read their look from one tested table shared with the blade’s flare, by the tell’s kind and the seconds left.

**7.5 What is felt**, through §5’s table: a parry holds the fight’s clock for 60 ms and up to 100 by weight, kicks the camera toward the clash and gives the hand a sharp 30 ms; a perfect one closes the lock’s corners into a ring for 150 ms. A guard broken slows the clock to 0.6 for 250 ms. A hit on you notches your health’s line and kicks the camera; the film is not tinted. A finisher clears the screen and the camera takes it.

**7.6 Many at once**: the lock moves by a flick to the next the rules name. An opponent starting a tell out of the picture is the edge’s mark.

**7.7 The hands**: strike (held for heavy), guard, dodge, the stance’s cycle, the Force’s four, the finisher (offered only when earned), the lock. Keys, a controller and touch each have a row in the one table of §9; by touch, a stick at the left and at most six at the right, the finisher appearing only when earned.

## 8. The camera in a fight

The shake, the pause and the lens’s punch are `src/lib/three/feel.js`’s, as they are (an event adds to one quantity, it decays, and the camera moves by its square under a cap). What is new is pure and tested under `src/lib/feel/`, called by the scenes, with a proof where it is maths (a kick and a rumble never past their caps; reduced motion gives nought):

- **One table.** An event’s kind and weight give the shake to add, the kick, the pause, the rumble and the film’s answer (§5). No scene holds a number of its own.
- **A kick has a direction**: toward the hit, or along the clash.
- **The pause of a hit** holds the fight’s clock for a few frames by weight; the rules see a smaller step and nothing else.
- **Flight**: the chase camera as it is. Added: a held “look at the pick” (the view swings to the picked ship while the ship flies on), if the map has none.
- **A duel**: the saber lane’s camera as it lands (#3285), then this lane’s: two framed, many framed, the lock’s change, a finisher’s cut.
- **A station**: the helm’s look, a battery’s recoil, the sortie’s chase view, after the capital lane’s three splits.
- **Reduced motion**: no shake, no kick, no swing; cuts. The pause of a hit moves no pixel and stays, as `feel.js` has it, with a setting of its own (§10).

## 9. Input

One table of actions a fight, each with its keys, its controller’s button and its touch control. The prompts, the guide and the settings read that one table, so a changed key shows everywhere. Keys can be remapped, with a clash named and a way back to the defaults. A controller has layouts (the default, the sticks swapped), a dead zone and a curve. A hold can be made a toggle (boost, guard). A prompt wears the cap of the hand last used.

## 10. Accessibility

One page of the menu, reachable in a fight: the HUD’s size and its contrast (the ink and keel at full, a scrim behind words); the four colour roles, with a set that is safe for each kind of colour blindness; shake, flash and the pause of a hit, each from none to full; cues by ear for a lock, a missile, low shields and a tell; rumble’s strength; captions for the radio; holds as toggles; the timing help the saber rules offer; the aim’s help as now.

## 11. The budget

The numbers are set from the measured cost and held by `scripts/combat-ui-cost.mjs --check`. In a steady fight: no React commit; no layout and no forced layout in a frame; at most 12 DOM writes a frame; no `filter`, `backdrop-filter`, `mask`, `mix-blend-mode` or `zoom` on anything over the canvas; at most 60 elements on the overlay and 6 layers; the scene’s marks in at most 2 draw calls. On the owner’s card the HUD’s share of a frame’s main thread is under 0.3 ms at the median and 0.6 ms at the 95th, at 3,840 × 2,160.

## 12. What the UI reads

The UI reads the rules and works nothing out again. Each lane offers one read-only, tested face in one shape: a meter as a number and its greatest; a state as one name from a closed list; an event with `at`, `by`, `to` and a `weight`; a refusal as an event with its why (agreed on #3001: 7797711278, 7797885019, 7797627656).

| fight | the face | still asked |
| --- | --- | --- |
| sabers | `src/lib/combat/sevenFormsHud.js` and the events of #3282, section 8 | weights, `refused`, the lock’s order, the tell’s look table |
| a capital ship | the capital lane’s read-only module and `src/lib/capital/events.js` | the seven items of 7797711278, section 1 |
| a ship hurt and lost | `struck.js`’s `damage()`, `worst()` and `worn()` today | the events of 7797711278, section 3 |
| the flight’s own fight | `combat/flight/`’s `targeting.js`, `sight.js`, `incoming.js`, `pilot.js` | who is on your tail, and whether a shot met shields or hull |

What the Destroyer’s own glass prints: the systems’ health and what is being mended; each battery’s lay, heat and whether it bears; the bay’s count ready, out and coming home; the engagement’s objective and its end.

## 13. The order, a pull request a piece

1. This design, with its frames.
2. The language’s tokens, presence as one state with its table, and the two benches’ budgets.
3. Flight on both maps: navigation gives way; the plot, the powers, the two lines of words; what leaves the screen.
4. What is felt: the table, the shake, rumble, the film’s answer in place of the red.
5. A battle’s lines, and the tablet’s grid.
6. The Destroyer’s stations, after each of the capital lane’s three splits.
7. Sabers: the fighters’ marks, the camera and the hands, as #3282 and #3285 land.
8. From the seat: the cockpit’s screens.
9. Input and its table; the accessibility page.
10. The menu over a fight.

## 14. For the owner to rule

- **O1.** In a fight a skin is its accent, its sight’s cut and its radar’s face; its frames stay on the calm panels and the menu (§3.7).
- **O2.** Numbers leave the fight: speed, kills and per cents (§3.5).
- **O3.** The red wash of a hit goes (§5).
- **O4.** The crew’s faces leave the fight; their lines stay as captions (§4.7).

The work goes on by these unless he says otherwise.

## 15. What is tested, and how it is checked

- **Pure, beside the file**: presence’s table; the plot’s strokes from the four systems; the ring’s share; the feel’s table, its shake and its cap; the actions’ table and a clash.
- **The sheet**: one test reads the fight’s sheets as text: every length a multiple of `--sight-u`, one line weight, the four colour roles and no others, no `filter`, `mask` or `zoom`, one reduced-motion block.
- **The count and the cost**: `scripts/combat-ui-shots.mjs --check` holds §3.3 and `scripts/combat-ui-cost.mjs --check` holds §11, before and after each piece.
- **Every hand**: keys, a controller and a supported tablet by touch (1180 × 820 and 820 × 1180). Phones stay on the Classic site and nothing here opens a way in.
- **The look**: every piece is shot on the owner’s RTX 5090 at Ultra and Low, 3,840 × 2,160 and 1,920 × 1,080, and judged in motion there.

## 16. Not in scope

Any rule of a fight; what a hit, a break or a blast looks like in the world; the figures, clips and blades; the nav map; the worlds’ own games; Battlefront.
