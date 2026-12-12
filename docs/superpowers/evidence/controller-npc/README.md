# Controller and character interactions, 11 December 2026

The input layer gives one reachable character the left trigger. The face buttons address that character once per press. Leaving range, changing scenes or disconnecting ends the conversation. The world owns proximity, visibility, dialogue and consequences. Some characters remember the player for one encounter or visit, while Hogwarts and Galaxy surface characters also have saved history.

## Mission and input handoffs

The follow-up checks used standard-mapped Xbox One and DualSense profiles in Edge. They cover switching between the browser's controller readings, physical keyboard events and mouse events in the same session. The input positions follow the [W3C Gamepad mapping](https://www.w3.org/TR/gamepad/). The hold-to-focus interaction takes its cue from [Rockstar's official gameplay demonstration](https://www.rockstargames.com/videos/1ook234t).

- [Flight, landings, missions and quest givers](flight-missions.md)
- [Middle-earth chapters, activities and Hogwarts characters](middle-earth-hogwarts.md)
- [C-137, the Citadel, Albuquerque and the Caribbean](episode-missions.md)
- [Scranton, Cybertron, Dot Matrix, the Death Star and Mario](other-worlds.md)
- [Music instruments and Invincible activities](music-and-invincible.md)
- [N64 emulator controls](n64-controls.md)

At the Avengers compound, View on Xbox and Create on DualSense both moved focus to the surrounding page. The D-pad moved to another control, keyboard Tab continued navigation, and switching back restored the world's input after the button was released. The world input reader returned no controller while the page owned it.

In each of the eight Avengers rooms, `scripts/avengers-controller-check.mjs` positioned focus on the entrance control, started the mission using A, exercised the live mission action with both layouts and used the keyboard before returning to the controller. Repulsor Range also exposed the firing state through trigger press and release. Pause was exercised through the games that showed the pause button. Both profiles shot the right target at Hawkeye's simple range. A keyboard shot the middle target and a mouse click placed the fourth arrow. Both profiles also used the 2D versions of Ricochet and Infiltration, including keyboard handoff. Their controller pause and mouse resume checks passed, and a controller throw cleared the first Ricochet room. Each mission’s start screen explains its controller bindings.

These sessions sample gameplay and decisions. The lists of registered characters and authored objectives include entries that were inspected in source. Physical Bluetooth and USB devices, full campaign completions and every character encounter remain unverified.

## Character decisions

| Place | What a choice can change | Evidence |
| --- | --- | --- |
| Hogwarts | Challenge a teacher and they can refuse a conversation. Reconciliation restores the authored dialogue. Staff, students, ghosts and patrols use their own identities. | Simulated Xbox pad in a 1024 × 768 browser at Snape's Potions classroom, including refusal, reconciliation and save inspection. |
| Universe space | Non-delegated named pilots acknowledge hails or refuse them. Friendly pilots can hold position. A challenged merchant leaves and remembers the quarrel if met again during the visit. | Simulated DualSense in the rendered Universe with Lando placed ahead of the ship. Regression tests also cover losing line of sight, a second meeting and hostile refusal. |
| Universe stations | A bartender can withhold a real market lead after a challenge. Reconciliation restores the lead. | With the station's economy and counter mounted in Edge, both controller layouts could address the keeper. After reconciliation, the keeper again reported demand for fuel cells three sectors away. Holding Talk over Close left the counter open. |
| Universe landings and generated planets | A challenged resident can end the conversation or physically back away. Ground residents continue loading around a walker who has left the ship. | Gandalf on a landing and a generated colonist on Selimo in a 1024 × 768 browser. Debug placement or spawning set up each encounter. |
| Middle-earth | Chapter residents can refuse advice or lines. The D-pad selects authored conversation branches. Road companions can be selected and addressed individually. | At Bree's West Gate, a simulated DualSense selected the second reply, mentioned Gandalf and received Harry's authored refusal. On the Road, the bumper selected Legolas and a challenge changed his response. Opening pause suppressed dialogue input. |
| Albuquerque | From a stopped car, nearby people can offer directions or refuse. Buildings block the exchange. | Rendered Saul encounter with simulated DualSense, plus reach, obstruction and refusal checks. |
| C-137 and Citadel | Rick can refuse to speak. Mortytown followers can pause or decline, and couriers can withhold errands. Concourse pedestrians and dimensional residents can be addressed at their drawn positions. | Rick declined a follow-up conversation in the rendered garage. In the Citadel, challenging Pim and then asking him for work left the courier errand idle. |
| Mario tribute | Toad can withhold his hint after a challenge. | In the rendered castle a simulated pad challenged Toad, asked again and received his refusal. The same run toggled sound from the title, started play and checked pause. |
| Caribbean | The six crew posters take focus individually. Challenging Gibbs can prevent him from telling his next story. | In Edge, Cross asked for a line. After L2 and Triangle, both the controller and keyboard received his refusal. Reconciliation restored his next authored line. A covering dialog suppressed the chord. |
| Other first-party casts | The Death Star, Cybertron and Dot Matrix preserve their authored responses and can withhold them. Avengers and Scranton have their own actor selection. | Targeted game rules and interaction checks. |

The Galaxy flight browser check exercised steering, weapons, Help, map, routing and throttle. The Minecraft check exercised entry, play, inventory navigation and stack actions. The Invincible page check exercised controller focus and its issue slider. In the rendered Red Book, a simulated Xbox pad dismissed the first-visit guide, aimed the right stick and rang Butterbur's bell with RT. It also moved button focus with the D-pad and turned from Bree to Amon Sûl with RB. In Metherria, pouring stopped on release or focus loss. The packing check moved the sticker to 55% across and 45% down, placed it and submitted it. These checks used standard-mapped browser snapshots.

The N64 return was exercised in Edge with the site's pinned EmulatorJS core and the released homebrews [Sblobber64](https://github.com/vrgl117-games/sblobber64/releases/tag/n64brew-jam-1) and [N64 Controller Test](https://github.com/Ryzee119/n64_controller_test/releases/tag/build-202008190836). A controller connected at startup was assigned to Player 1. Its face button changed the N64 A bit in the cartridge's own display. While the running frame had focus, holding both stick buttons for one second returned to Dot Matrix, including from fullscreen. Pre-held and short presses were ignored. The emulator's remapping screen accepted a stick-button binding and stayed open. Two separate Salsa64 diagnostic ROMs logged WebAssembly errors. The full third-party toolbar remains unverified. ROMs were supplied locally for the checks.

Initial ROM selection and audio activation can require a keyboard, mouse or touch gesture. Battlefront, Eaglercraft and ROM gameplay have independent controls and NPC logic. Complete physical-controller playthroughs, every mission and every incidental character remain unverified. Scripted encounters such as Citadel council proceedings retain their own controller decisions. Multiplayer avatars, wildlife, scenery and cinematic extras are distinct from characters with a player conversation.
