# Episode missions and input handoffs

## C-137 and the Citadel

The thirteen story entries in `src/components/rickmorty/adventure/episodes.js` are Wiped, Arcade money, House guests, Small problems, Heat, Bad deals, The Jerry problem, Prime time, Fairy tales, The Citadel, The sector, Big score and Evil Rick. Their objectives advance from world actions, minigame wins and story events. The input audit followed the action handlers shared by those objectives.

| Activity | Inputs and ownership audited |
| --- | --- |
| Street, interiors and the dimensional dial | Movement, use, Rickall encounter, power, wardrobe, journal, emote wheel and portal selection in `world/RmWorld.jsx` and `world/padActs.js`. The dial, map, journal and games have separate input ownership. The wardrobe uses L3. The world waits for controls to return to neutral after a handoff. |
| Pocket dimensions | The destination definitions, mission goals and game rules under `world/dimensions` and `world/games` cover finding objects, deals, timed holds, sequences, power, freezing and climbing. Nearby authored residents remain available to the social input handler when no controller is connected. |
| Arcade, Get Schwifty, Roy and the Sewer | The game accepts live actions while playing. Roy also owns its event cards. Nonplaying screens expose their buttons to the shell. Changing phase or browser focus drains held controls before play resumes. |
| Portal Panic | The play area accepts sticks, triggers and gadgets while focused. R3 toggles autofire. The page can regain focus between runs. |
| The Citadel | Concourse and Mortytown movement, conversation, camera, wardrobe, map/list, emote wheel and story cards were reviewed. Morty Mart, the back-room card table, Simple Rick's wafer line and its rest screen expose their controls as dialogs for controller navigation. Councillors, residents, companions and interactive dimensional crowds use the actor selected in the world. |

**Browser checks.** With standard-mapping Xbox One and DualSense profiles in Microsoft Edge, each run moved to the arcade using its development location shortcut, opened cabinet 2 with A/Cross, started the game, used keyboard left, controller down and a pointer on the chute controls, paused with Menu/Options, and exited using Escape. The controller remained connected throughout.

In separate Edge runs, each profile completed all 16 crates in the Morty Mart stockroom. A location shortcut placed the player inside. For each crate the check selected the matching shelf, rotating between A/Cross on the focused shelf, its number key and a pointer click. Each step asserted that the queue decreased by exactly one. Both profiles received the stocked result and exited with B/Circle.

The planet surfaces use the shared surface controls. Their things-to-do lists and odd-job rows accept shell navigation and block input to the underlying surface while a player selects a task. The eight existing RmSurface component tests passed. The surface list was inspected in source; the Citadel and arcade results above were observed in a browser.

## Albuquerque

The city driving controller covers steering, throttle, brake, handbrake, recovery, camera and horn. D-pad Down starts a timed delivery. A/Cross enters or washes at the nearby location, LB/L1 throws the pizza at the house, L3 advances time, and D-pad Left/Right opens places/driving settings. A menu or covered world stops underlying inputs, and previously held controls must return to neutral when ownership changes. The guide in the driving HUD and the same authored keyboard commands remain available.

In Edge, each emulated controller profile started a timed delivery to the cow house, changed the view using the keyboard, changed it back using D-pad Up, and opened and closed driving settings during that delivery. The kitchen and business pages are separate from the city's driving simulation. These runs exercised the start of a delivery, not a complete route or each business's progression.

## Caribbean

The six interactive crew posters share one decision mechanism per character. The poster's primary action asks for help, and the visible “Speak to” control exposes Greet and Challenge to keyboard, pointer and touch users. The focused poster also accepts the controller social actions. A challenge changes whether the primary action receives help. Gibbs's primary action uses his authored voice-line handler when he agrees.

An Edge check with each connected controller profile used keyboard Enter for Gibbs’s Challenge and clicked his primary action with the mouse. Each time he refused the request. The earlier held-trigger and reconciliation results are in [the character audit](README.md#character-decisions).

Dead Man's Tide uses the focused active helm for ship movement, cannons, repair and interactions. R3 switches its view. Pausing yields the controller to the page and resuming waits for neutral. The same ship controls feed the patrol, treasure chests, fort, Flying Dutchman and Kraken chapters. Coverage concerns their input paths. Completing all chapters, all thirteen episodes or every pocket dimension was outside the browser runs. Edge used emulated Gamepad API devices. Physical USB and Bluetooth transport were not exercised.
