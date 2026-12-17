# The game’s interface outside a fight: asked for, one sheet, one way through

2026-12-17. The owner, today, to the combat UX and UI lane’s manager: “Okay spawn another session for general game ui and stuff too to make it like this and AAA and good UX and Ui the current UX ui sucks sitewide anyways”. “Like this” is that lane’s design, of which he said: “make sure they have a cloud session in depth with fable to make a UX and UI that's highly performant and combat looks like a modern game not form 2000s and isn't cluttered.” And of every lane: “everything must be photorealistic and AAA style”.

His earlier words bind it too. Of the whole site, 13 December: “Audit the entire site for UX/UI weaknesses in terms of spacing and dialog boxes and style / art”. Of the HUD’s character, 7 December: “make sure the things within the GUI like radar and stuff follow the theme, also make it better and more unique instead of a basic squared rectangle … put more thought to the designs.” Of the home stations’ landings, 11 December: “Make sure text spacing and ui spacing and Ui UX is perfect as well and animations are flawless without lag”. And the picture’s standard (`docs/health/GRAPHICS.md`, “The HUD”): the screen is about 95% picture, and where the world can show a thing it is shown there.

This is the design for every interface of the game that is not a fight and not the world itself: the way in, loading and the ways between places, the menu and its tabs, the settings, the guide, notices, flying when nothing is after you, the map, on foot outside a fight, talking, things to do, and each world’s own HUD and menus; by keys and a mouse, by a controller, and by a supported tablet’s touch. Phones use the Classic site and nothing here opens a way in. It changes no rule of any game. It speaks [the combat UX and UI design](2026-12-17-combat-ux-and-ui-design.md)’s language (its section 3, with its amendments) and adds only what an instrument does not need and a menu does: a sheet, a list, a tab, a field, a prompt, a line of news. It finishes [the quiet HUD](2026-11-18-quiet-hud-design.md) for the calm screen, and takes up what [the site’s audit of 13 December](2026-12-13-ux-ui-audit.md) left open.

## 1. What is wrong today

The audit with its pictures is on the coordination issue (#3001): every screen shot with its plate and counted (`scripts/game-ui-shots.mjs`, [the evidence](../evidence/game-ui/README.md)), and every screen used by keys alone, a controller alone and touch alone (`scripts/game-ui-walk.mjs`).

| | fault | where |
| --- | --- | --- |
| G1 | **The menu is a dashboard.** A slab of navy holding boxes in boxes: a row of numbered tabs, under it a head with a boxed “PAUSED”, under that on the Ship tab a second row of seven tabs, then a grid of square tiles each with an icon, a word and a key cap, a third column of detail and a button that opens another page. Its foot is a line of five shortcuts in a second face. The picture behind it is gone. | `runtime/hud/PauseMenu.jsx`, `pause.css`, `universe/menu/` |
| G2 | **Three interfaces draw one menu, and most worlds keep a second.** One frame wears three sets of tabs (flying; on foot and in a world; one world its own), and about fourteen worlds keep another menu in the top corner beside it, which a controller cannot reach. The settings are drawn in three places. | `universe/menu/{FlightMenu,GroundMenu,WorldMenu}.jsx`, `runtime/hud/Menu.jsx`, `universe/FlightSettings.jsx` |
| G3 | **No one way through.** `Esc` shuts the whole menu from any depth while a controller’s B backs one level; on foot with the pointer held `Esc` takes three presses; a tab’s body is not there when it is asked for (“One moment…”, “Unrolling the chart…”); focus is trapped by one shared rule and by five written by hand. | `runtime/hud/pause.js`, `lib/useDialog.js`, `lib/focus.js`, the launch, the guide, the tour, the nav map |
| G4 | **Things stand on the picture that are not being used.** Flying with nothing near: a framed chip and a framed two-sided switch, a framed hold reading “0/12”, a framed strip of three boxes (a radar with a word and a figure, the shields’ bar and per cent with the speed’s figure, the jump’s key in a box), a strip at the left edge. Each wears its ship’s frame: dashed, notched or doubled. | `universe/hud.css`, `frames.css`, `runtime/hud/cluster.css` |
| G5 | **Every place says the same thing its own way.** Six separate toasts; about thirteen ways of showing someone talking; about seven lists of things to do; three wheels of gestures and one line of number keys; the universe map’s one line of prompt carrying about thirty states chosen in one chain in the scene. | the worlds’ HUDs; `universe/scene.js`’s `placePrompt` |
| G6 | **A hand is told about another hand’s keys.** A controller’s caps are one family’s letters whatever pad is held; the menu’s foot names keys while a pad is in the hand; the gestures have no way by a controller or by touch; the map’s chart cannot be moved by a controller. | `lib/padInUse.js`, `games/PadNavigation.jsx`, `universe/NavMap.jsx` |
| G7 | **Teaching is a wall or nothing.** The galaxy shows a card of keys; on foot a line of keys for sixteen seconds; the universe map teaches nothing while flying. | `galaxy/KeysCard.jsx`, `universe/FootHint.jsx` |
| G8 | **Words on a sheet are too dim to read**, and sizes, faces and weights are mixed block by block. | the menu’s tabs’ bodies |
| G9 | **Its cost was never measured**: what opening the menu costs, what the calm screen writes a frame, what a toast’s coming and going costs. | — |

What is right and stays: the sight and its marks; numbers through refs; the nav map as a star chart; the kit as the one place a world’s HUD is drawn from; the shared dialog rule (`lib/useDialog.js`); a controller’s walk about a dialog; a ship’s and a world’s character.

## 2. What was learnt from, and the limit

Principles only. No shape, layout, icon, sound or name of any game is copied, and no still of one is in the repository (the limit of [the genre note](../../research/2026-12-15-space-combat-genre.md) holds).

| studied | what it does well | what this design takes, built its own way |
| --- | --- | --- |
| Ghost of Tsushima | nothing stands on the picture; the way to go is told in the world | the calm screen (§3.1, §7) |
| Red Dead Redemption 2 | what you carry and where you are come when they change or are asked for, and go | on change, or asked for (§3.1) |
| God of War Ragnarök | one menu turned by two buttons, the same everywhere; a legend of the hand’s acts that never moves | the menu and the legend (§4.4, §6) |
| The Last of Us Part II | a setting is a row, and the row in focus explains itself; a hold can be a toggle | the settings (§6.5) |
| Elden Ring | a prompt is a cap and a verb at one place, and nothing else | the one prompt (§9) |
| The Legend of Zelda: Breath of the Wild | a control is taught when it is first needed, once, where the eye already is | teaching (§9.3) |
| Horizon Forbidden West | a map a controller moves about as fast as a mouse: the cursor leans to what is near | the map (§8) |
| Firewatch | someone talking is a caption, and what you may answer is a short list picked without leaving the world | talk (§10.2) |
| Helldivers 2 | a wheel held, flicked and let go | the gestures’ wheel (§10.3) |

## 3. The language: what a calm screen and a sheet add to the fight’s

Everything in section 3 of the combat UI’s design holds here: the sight’s line and its casing, the nav map’s shadow under every word over the picture, two sizes of one family on the picture, four colour roles, two channels, 150 ms. This section adds what that one leaves to this lane.

**3.1 On change, or asked for.** When nothing is after you, four things stand on the picture and no others: the sight at rest with what the nose is on; the way out; the site’s switch; the plot’s ghost. Everything else is one of four kinds, and each kind has one place:

- **on the thing itself**: a place’s name on approach, the mark on what a prompt is about, a sign, a console;
- **a prompt**, when something can be done, for as long as it can;
- **news**, when something changed, for four seconds;
- **a sheet**, when it is asked for, until it is sent away.

A count is never shown because it exists. The hold is told when it changes and when it is nearly full, and is in the menu; so are credits, the level and the law’s words.

**3.2 The calm screen’s places.** The fight’s five places hold. In `calm` these stand beside them:

1. **The foot’s middle, 86% down: the one prompt.** Teaching stands here too, in the prompt’s own shape.
2. **Top centre: the one line of news.**
3. **Top left: the voice**: who speaks and their line; their face beside it when it is calm.
4. **Top right: the way out**, and beside it the site’s switch.

The bottom corners, the left and right edges and the middle are the picture’s.

**3.3 Where you are: a second word.** Presence says how hot it is. A second word, `where`, says where you are and what has the screen: one value at a time from a closed list, this lane’s, in a module of its own beside presence (`src/runtime/hud/where.js`), ruled with the combat UI and the space stations lanes (#3001, comment 7801035459). The combat UI’s one table reads both: a part shows only where its row lets it, by `shows(part, state, where)`.

| `where` | you are | read as |
| --- | --- | --- |
| `cruise`, `bound`, `parked` | flying: nowhere picked; to a picked place; holding off a place you can dock at or land on | `play` |
| `docking` | flown for you at a place: a run in, a launch | `play` |
| `afoot` | walking, anywhere | `play` |
| `seated` | at a seat or a station that has the hand | `play` |
| `talk` | in a talk: the world goes on and the answers have the hand | `play` |
| `sheet` | a sheet is open at a side: the world goes on and can be seen | `sheet` |
| `cover` | the menu or the map has the screen: the picture is held and dimmed | `cover` |
| `between` | a way between places has the screen | `between` |
| `page` | a Classic page is up over the game | `between` |

The last five lie over one of the first six, which is kept and comes back when they go. Under a `sheet` the prompt and teaching give way to it and the news stays; under a `cover` every part on the picture is away; `between` shows its own line and nothing else.

**3.4 A sheet’s material.** One glass, the kit’s (`--hud-glass-ui`), edged by the hairline and lit along its top, never blurred. **No box stands inside a box.** A sheet is one surface: what is in it is set apart by space, by a hairline rule and by type, never by a frame of its own. A cover has no box at all: the held picture is dimmed by the keel’s dark at 0.78 and the cover’s rows lie on it, in one column no wider than 1,120 u.

**3.5 Type on a sheet.** One family, the skin’s text face or the house sans. Three sizes: a title (24 u), a row (16 u, the prompt’s size) and a note (13 u), each times the HUD’s scale. Sentence case, no letter-spacing, capitals only on a key cap, figures tabular. A title may wear the skin’s title face: that is where a character’s lettering lives. Three inks: full for a name and for the row in focus, the ink (0.86) at rest, quiet (0.62) for a note; nothing fainter, and a thing that cannot be used is quiet with its why beside it.

**3.6 Colour.** The fight’s four roles and no others. The accent is the place’s: the ship’s, the world’s. It marks what is in focus and what is chosen, and nothing else. The warning marks what cannot be undone and what was refused; its lesser, a caution; the friend’s green, what is done.

**3.7 Focus is one mark.** The row in focus has its words at full ink, a bar of the accent 3 u wide at its leading edge and a wash of ink at 0.06 across it. Nothing else about it changes and nothing moves. A control in focus outside a list takes the house ring: 2 u of the accent, 2 u clear of it. A mouse’s hover is focus. With keys or a controller in use, exactly one thing on a sheet is in focus, always.

**3.8 The character, on a sheet.** A skin or a world gives a sheet five things and no more: its accent, its text face, its title face, the cut of its key cap (the kit’s `--hud-key-*`, as now) and **one edge**: how the sheet’s top rule is drawn, from a closed list the kit draws in the sight’s line (plain, ticked, notched, stencilled, doubled), a skin naming one. The frames of [the character’s decision](../../decisions/2026-12-07-the-universe-wears-a-character.md) leave the picture: no chip, strip or word on the picture wears a frame, in calm as in a fight. What the owner asked of them, a GUI that follows its theme and is not “a basic squared rectangle”, is kept where a surface is asked for and a shape can be read: on the sheet. **For the owner to undo with a word** (§16, U1).

**3.9 Motion.** A sheet comes in 150 ms and goes in 150 ms, by its opacity alone; a cover’s scrim with it. Focus moves at once. A tab’s body changes in 120 ms. Nothing loops: a load’s progress is a meter that moves when the load does. With motion reduced every one is a cut.

**3.10 Two channels.** Each act on a sheet is told to the eye and the ear: four cues (a move, a confirm, a step back, a refusal), the sounds lane’s to make. A confirm and a refusal are felt in a controller through the feel’s table. A refusal says why, in the sheet’s note line, for as long as the row is in focus.

**3.11 The clutter budget**, held by the count (`scripts/game-ui-shots.mjs --check`), at 1920 × 1080 with keys or a controller:

| the screen | cover | panels | words | caps | sizes | colours | and |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `play`, calm, at rest | 1.5% | 0 | 6 | 1 | 2 | 4 | the middle half holds only the sight and what the nose is on; the one cap is the way out’s, while it is taught |
| with a prompt | 2.5% | 0 | 7 more | 2 more | 2 | 4 | one prompt, with a second act at most |
| with news | 3% | 0 | 18 more | 1 more | 2 | 4 | one line of news, with a second line at most |
| with a voice | 3% | 0 | two lines more | 0 | 2 | 4 | one voice |
| a sheet at a side | a third of the width at most | 1 | its own | the legend’s | 3 | 4 | no box in a box; every word 4.5 to 1 or better |
| a cover | its own | 0 | its own | the legend’s | 3 | 4 | seven tabs at most; a legend of four acts at most; every word 4.5 to 1 or better |

By touch the controls are counted apart: at most 8 on the picture.

## 4. One way through, for every hand

**4.1 The verbs.** A sheet answers nine, and they are rows of the hands’ one table (`src/lib/input/`), beside the fight’s grammar and never against it: where a key and a button are a pair in a fight (`Space` and A, `R` and Y, `Q` `T` and LB RB, `Esc` and Start) they are a pair here.

| the verb | keys | a mouse | a controller | touch |
| --- | --- | --- | --- | --- |
| the way out: opens the menu; held half a second, shuts everything | `Esc` | the way out’s mark | Start | the way out’s mark |
| back, one level | `Esc`, `Backspace` | the legend’s Back | B | the legend’s Back |
| confirm | `Enter`, `Space` | a click | A | a tap |
| move | the arrows; `W` `A` `S` `D` outside a field | its hover | the D-pad, the left stick | |
| change a value | `←` `→` | a click, a drag | `←` `→` | a tap, a drag |
| the last and next tab | `Q` and `T`; a number picks one | a click | LB and RB | a tap |
| the last and next page | `Page Up` and `Page Down` | the wheel | LT and RT | a drag |
| the row’s other act | `R` | its own button | Y | its own button |
| scroll | | the wheel | the right stick | a drag |

In the world three keys open a sheet straight: the map (`M`), things to do (`L`) and the guide (`?`). A controller’s button for each is the hands’ table’s to give; each is also a row of the menu, so a controller and touch reach all three whatever it gives.

**4.2 Focus.** A sheet opens with focus on what was last in focus there, else on its first row. Focus stays inside it. When it shuts, focus goes back where it was. One rule does this for every sheet (`lib/useDialog.js`, which the menu takes too): no sheet traps focus by hand.

**4.3 Back is one level, always, by every hand.** A field being changed, then its row; a page, then its list; a tab’s list, then the tab; the first level, then the picture. `Esc` held, or Start, shuts from any depth. A fight’s station backs out one level before `Esc` is the menu’s (the hands’ grammar). Where the pointer is held on foot, the first `Esc` is the menu’s: it frees the pointer and opens the menu in one press.

**4.4 The legend.** One line at a sheet’s foot says what the hand in use can do now, and nothing else: at most four acts, each a cap and a word, Back first. It is read from the hands’ table, so a changed key shows at once. Its caps are the hand’s: keys by the visitor’s own layout; a controller by its family (letters, shapes, or places on a diamond); by touch no caps, and only Back shows, as a button. Each act in the legend is a button for a mouse and a finger. The menu’s line of shortcuts goes; the shortcuts stay.

**4.5 State kept.** The tab, the page in it, the row in focus and the scroll are kept for the visit: a sheet opened again is as it was left. The tab is kept between visits.

**4.6 A press is never lost.** A sheet’s code is fetched when the place has drawn and is idle, before it can be asked for; a press made while something is still coming is kept and answered. A body that is not ready draws its rows’ rules and no words; “One moment…” is not a state.

**4.7 Hold to confirm.** What cannot be undone (start over, leave the ship, jettison the hold, reset every setting) is confirmed by a hold of 0.6 s: the cap’s ring closes; let go early and nothing happened. A dialog is kept for a question with more than two answers.

**4.8 A field.** While a field is typed in, the keys are its own; `Esc` leaves the field before it does anything else. A controller types with the site’s own keys on the screen (`games/PadKeyboard.jsx`).

**4.9 Wide and narrow are one model.** A rail and its rows are two levels. A wide screen shows both side by side; a tablet held upright shows one at a time, and Back is the way between them. Nothing is laid out twice.

## 5. The parts

One drawing each, in the kit (new files, `src/runtime/hud/menu/`), read by every place. Each takes plain values and callbacks, as the kit’s parts do.

- **The cover** and **the sheet at a side**: §3.4. A sheet at a side is 420 u to 560 u wide, at the right unless the thing it is about is there.
- **The tabs**: words alone, the open one at full ink with the accent’s rule under it; the two caps that turn them at the row’s ends.
- **The rail**: a list of a tab’s sections, in focus like any list.
- **The row**: 44 u tall; a name; at its end a value, a state or a mark that it opens; under the name, where it helps, a note. One act by confirm, at most one other.
- **Four fields**, each a row: a switch; a choice (its values side by side when four or fewer, else the one chosen between two marks that step it); a slider (a meter in the fight’s weights, with its figure); an act (a button: one primary to a sheet at most, in the accent).
- **The dialog**: a title, one line, two to four answers as rows, the safe one in focus.
- **The legend** (§4.4), **the cap** (a key’s; a controller’s by its family; none by touch) and **the hold’s ring** (§4.7).
- **The prompt** and **its mark** (§9); **the line of news** (§7.3); **the voice** (§7.4); **the tracker** (§10.4); **the talk** (§10.2); **the wheel** (§10.3).
- **A list longer than its window** draws only the rows in view, and says there is more by a rule fading at that edge.

## 6. The menu: one, everywhere

**6.1 One menu.** The way out opens it: a cover, on the tab last used. It is the same menu flying, on foot and in every world; its first tab is the place’s own. A world’s second menu in the top corner goes: what it held is that first tab’s rows (the worlds’ rule, “one Menu”, made true). **For the owner to undo with a word** (§16, U4).

**6.2 Its head** is one line: where you are and who with, as a title and a note. No boxed tag: whether the world is held or goes on is one word at the legend’s end.

**6.3 Its tabs**, in today’s order. Flying: Ship, Cargo, Map, Online, Settings, Help, Site. On foot and in a world: the place’s own (the world’s name), Crew, Cargo, Online, Settings, Help, Site. Their own keys stay (`H`, `I`, `M`, `O`).

**6.4 The Ship tab is the ship.** Her picture stands at the left as the hangar draws her. Beside it one rail: Crew, Arms, Systems, Powers, Skills, Paint, Shipyard, each row’s note its state in a line (“Quad lasers, flak burst, concussion missiles”). A row opens its page: a list, the row in focus explained beside it, the picture turned to that part of her. Three levels and no more: the tab, the page, the row. The second row of tabs, the grid of tiles and the button to another page go.

**6.5 Settings.** A rail of sections (General, Graphics, The picture, Sound, Controls, Accessibility, Data, This device; the Controls and Accessibility pages’ content is the combat UI lane’s). Each setting is a row; the row in focus says in the note line what it does and, for the picture’s rows, what it costs. A change is live. The row’s other act puts it back as it came; the section’s last row puts the section back, by a hold. The corner panel of flight settings goes: its rows are here.

**6.6 The other tabs**, in the same parts. *Cargo*: one line of three figures (credits, the hold, the level), then the hold and the orders as two lists; an order’s act is to take it, its other act to fly there. *Online*: a field, an act, then who is here as rows. *Help*: a rail of Controls (the hands’ table for the place you are in, for the hand in use), Questions (rows that open) and the checklist. *Site*: the site’s pages as rows, a name and a line each, then the résumé, search and, by a hold, start over. *A world’s own tab*: what its corner menu held, as rows, and aboard the Star Destroyer the one row she cannot give any other way, Leave the Star Destroyer (the capital ships lane’s rule; out in her fighter the menu offers no way to drop it).

**6.7 The same parts on a Classic page.** The settings’ sheet, the guide and the palette are the shell’s there and read its themes; their rows, their focus, their legend and their one way through are these.

## 7. Flying when nothing is after you

**7.1 What stands**: §3.1’s four. The way out is the fight’s pause mark, top right; its cap stands beside it until the menu has been opened three times, and for 5 s when the hand changes. The site’s switch is one word beside it, “Classic site”, in the ink with the shadow: where you are needs no label. **For the owner to undo with a word** (§16, U3).

**7.2 What leaves the calm screen**, and where each is now:

| today | designed |
| --- | --- |
| the framed chip and the two-sided switch, top left | the way out and one word, top right |
| the hold’s panel | news when it changes (“2 iron taken · hold 5 of 12”); once, in the caution’s colour, when it is nearly full; its list in the menu |
| the strip’s radar with “Scan” and a figure | the plot’s ghost (the fight’s); a scan is a prompt when there is something to scan |
| the shields’ bar and per cent, the speed’s figure | gone in `calm`; the fight’s instruments carry both when they matter |
| the jump’s key in a box | the prompt, “`J` Jump · Areneris”, when a star is under the nose; while the drive charges the cap’s ring fills, so its charge is seen for the first time |
| the height’s strip | shown while the height changes and for 2 s after |
| the law’s stars and words | the stars alone, top centre; its words are news when they change |
| the comms’ card | the voice (§7.4) |
| the arrival’s title, the earn note, the map’s notes, the pocket universe’s tag, the fly-past’s pill, six toasts | the line of news (§7.3); the fly-past’s stop is a prompt |
| the keys’ card, the line of keys | teaching (§9.3) |

**7.3 The line of news.** Top centre, one at a time: a line at the prompt’s size, at most nine words, and under it where it helps a second at the label’s size. Four seconds, a second more for each six words past six. A queue of three; more are told as a count. Four kinds from a closed list, each with a weight: you arrived (the place’s name and its own one line), you gained, something changed, the site says. News that can be acted on carries one cap and one verb at its end, and is a button for a mouse and a finger. In a fight news waits, and what is stale when the fight ends is dropped. One tested queue feeds it (pure: its order, its merging, its rate), and every place’s toast is it.

**7.4 The voice.** Top left: the speaker’s name in the accent at the label’s size, their line under it at the prompt’s size, two lines at most; when it is calm, their face beside it, round, 40 u. No card. In a fight the face leaves and the line stays (the combat UI’s O4).

**7.5 By touch.** The fight’s arc of controls, with in `calm` only what calm can use; the prompt is its own button, 76 u, at the right thumb; the way out top right at 44 px.

## 8. The map

The star chart is the menu’s Map tab, as [decided](../../decisions/2026-12-03-the-nav-map-is-the-menus-map-tab.md), and a cover: the chart has the screen under the tabs. Where you are is one line at the foot’s left. A place picked shows its card at the right: its name, its kind, how far, the drives as a choice with the time each takes, and one act, Go. The list is a sheet at the left, asked for by the map’s other act (`R`; Y), with its search as its first row and its kinds as tabs. A controller moves a cursor with the left stick, and the cursor leans to the nearest place; LT and RT draw the chart in and out; A picks; with a place picked, A again goes. Keys: the arrows or `W` `A` `S` `D` move, `+` and `-` draw in and out. A mouse drags, wheels and clicks; touch drags, pinches and taps. A place’s names and marks on the chart are the chart’s as they are.

## 9. Prompts and teaching

**9.1 One prompt.** A cap, a verb, a thing: “`E` Dock · Home”. It stands at the foot’s middle for as long as the act can be done, comes in 150 ms and goes in 400 ms. One at a time: the nearest act wins, by one tested rule every place feeds (the space stations lane writes it; the kit takes it). A thing with two acts may show the second beside the first, smaller. An act that cannot be done now shows quiet with its why (“Dock · too large for this bay”). A hold shows its ring. By touch the prompt is the button.

**9.2 Its mark.** What the prompt is about wears a mark in the world: the pick’s corners at the thing’s size, in the ink. So the eye is told where before it is told what.

**9.3 Teaching.** A control is taught the first time it can be used, as its own prompt, at the prompt’s place: no card, no line of keys. What has no thing to stand by (the throttle, the nose, a look about on foot) is taught one at a time in the prompt’s shape when it is calm and nothing else is offered: it goes when the control has been used three times, or after 12 s, and the next comes. What has been learnt is kept and never taught again; a setting turns teaching off. The guide holds every control, read from the hands’ table.

## 10. On foot, outside a fight

**10.1 Doors and things** are prompts (§9), their words the place’s.

**10.2 Talk.** Who speaks, in the accent, and their line under it, at the foot above the prompt’s place: a caption with the shadow, two lines at most, no box (with the contrast setting on, a scrim). What you may answer is up to four rows above it, each with its number’s cap; a controller moves and confirms, touch taps. Back leaves the talk where the cast allows. A line is stepped on by confirm. Who speaks and what they say is the living cast’s; this is how it is shown, once, for every world.

**10.3 The gestures’ wheel.** Hold its key (`Z`; the button the hands’ table gives a controller; a mark by touch) and a ring of up to eight gestures stands round the middle, each a glyph and a word; lean to one and let go. Let go in the middle and nothing happens. It replaces the line of number keys and the three wheels the worlds drew apart.

**10.4 Things to do.** One tracker: the thing in hand as a line of news when it changes and when you arrive, and for 6 s when you have stood still for 20. Its list is a sheet at a side, on `L` and in the menu: rows, the one in hand first, what is done marked in green.

## 11. The ways in and between

A way between places is a cover of its own depth (`between`): the place’s name as a title, its own one line, and a meter that moves only as the load does, over the page the site already draws there (the chart that shows where you are going, a film, a crossing). Where it may be skipped, one prompt, by a hold, at the foot’s right. Nothing spins. The launch’s screens, the first question of how to look round, the world gate’s card and the card of a device that cannot run a world are the kit’s dialog and cover: their words stay as they are, and they take the one way through and the legend.

## 12. Every world

**What is common** is how it is used: the way out and the one menu; the nine verbs; the one prompt at the foot’s middle with its mark; the line of news; talk; the wheel; the tracker; focus and the legend; the caps of the hand in use; by touch, a stick at the left and at most eight controls at the right in the kit’s sizes, the way out top right.

**What a world keeps** is its character (§3.8) and what is its own to draw in its world: Hogwarts’ wand, spells and map; Cybertron’s energon; a town’s ring. These are instruments, and are held to the fight’s language: on the thing, on you, at the sight, at the edge or at the flanks, in the line and its casing, with no box.

**The tributes** (Dot Matrix, the 64, the block game) draw as their hardware did, their own menus and talk included. They still answer the way out, back and confirm by every hand, wear the hand’s caps, and offer the one menu from their own.

## 13. The budget

Set from the measured cost and held by the cost’s bench (`scripts/combat-ui-cost.mjs`, with this lane’s scenes).

- **`play`, calm, steady**: no React commit; no layout and no forced layout in a frame; at most 6 DOM writes a frame; no `filter`, `backdrop-filter`, `mask`, `mix-blend-mode` or `zoom` on anything over the canvas; at most 40 elements on the overlay and 4 layers.
- **A cover up**: while the world is held the scene draws no frame; while it goes on (online) the scene draws at most 15 a second behind the scrim. Opening it: no task over 50 ms; on the owner’s card its first frame within 100 ms of the press and a tab’s body within 50 ms. A list of any length draws at most 30 rows.
- **A sheet at a side**: opens in 50 ms and costs the scene no frame.
- **A prompt, news, the voice**: opacity and transform alone; their words written once a change.

## 14. What the interface reads

The interface reads and works nothing out. Each lane offers one read-only, tested face in one shape (the combat UI design’s §12 holds: a meter, a state from a closed list, an event with a weight, a refusal with its why).

| from | the face |
| --- | --- |
| every place | the acts in reach, nearest first: the verb, the thing, the hand’s action, whether it can be done and why not, whether it is a hold |
| the living cast | a talk: who speaks, the line, what may be answered and which can be picked, whether a line may be stepped on |
| a way between places | its phases by name, how far through it is from 0 to 1, whether it may be skipped, its name and one line (the way into a planet gives the first three already: `src/lib/land/flight/entry.js`’s `entryProgress`) |
| any lane | news: its kind, its line, its weight, its act if it has one |
| a place with things to do | the thing in hand and its steps, each done or not |
| the hands’ table | an action’s cap for the hand in use, and a controller’s family |
| presence | the fight’s one state |

## 15. The order, a pull request a piece

1. This design, with its frames: every screen drawn as designed over real plates, judged in rounds.
2. `Esc` in one press wherever the pointer is held (§4.3): small, and wrong in every walked place today.
3. The sheet’s kit (§5): the parts and the one way through as pure, tested rules; new files, nothing a visitor sees.
4. The menu on the kit (§6.1 to §6.3), then the settings (§6.5), then each other tab.
5. The calm screen (§7): the way out and the switch, the prompt, the news, the voice; what leaves.
6. Prompts and teaching in every place (§9).
7. The map (§8).
8. Talk, the wheel and the tracker (§10).
9. The ways in and between (§11).
10. The worlds, one at a time (§12): the one menu, then each world’s instruments.

## 16. What this changes that the owner may undo with a word

- **U1.** A ship’s and a world’s frames leave the picture; their character is on the sheet (§3.8).
- **U2.** The hold’s panel, the shields’ figure and the speed’s figure leave the calm screen (§7.2).
- **U3.** The way out moves to the top right and the site’s switch becomes one word beside it (§7.1).
- **U4.** A world has one menu: its corner menu’s rows are the first tab of the menu (§6.1).
- **U5.** The keys’ card and the lines of keys go; a control is taught when it is first needed (§9.3).

Each is a sheet’s rules or a row of a table, small to put back. The work goes on by these unless he says otherwise.

## 17. What is tested, and how it is checked

- **Pure, beside the file**: `where` and what lies over what; the one way through (what a verb does at each level, where focus lands, what is kept); the queue of news; the rule of the nearest act; the legend for a hand; a list’s window.
- **The sheet**: one test reads the kit’s sheets as text: every length a multiple of the unit, three sizes, the four colour roles and no others, no box in a box, no `filter`, `mask` or `zoom`, one reduced-motion block.
- **The count, the walk and the cost**: `scripts/game-ui-shots.mjs --check` holds §3.11, `scripts/game-ui-walk.mjs --check` holds §4 (every control reached by each hand, focus seen, back one level, no dead end, the hand’s own caps), and the cost’s bench holds §13, before and after each piece.
- **Every hand**: keys, a controller and a supported tablet by touch (1180 × 820 and 820 × 1180). Phones stay on the Classic site and nothing here opens a way in.
- **The look**: every piece is shot on the owner’s RTX 5090 at Ultra and Low, 3,840 × 2,160 and 1,920 × 1,080, and judged in motion there.

## 18. Not in scope

Any fight’s screen, what a fight feels like, the hands’ table and its rules (the combat UI’s); what a station shows and asks, and when (the space stations lane’s); any rule of a game; what the world looks like; who speaks and what they say; the Classic pages beyond the shell they share with the game; Battlefront.
