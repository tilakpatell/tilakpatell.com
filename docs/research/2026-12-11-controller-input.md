# Controllers across the site

11 December 2026. The question: how can a DualSense or Xbox One controller drive both a browser interface and the worlds, and what can the site learn from games with contextual interactions?

## Browser and libraries

The [Gamepad specification](https://www.w3.org/TR/gamepad/) gives a standard arrangement by physical position, not by printed button name: south/east/west/north are buttons 0–3, shoulders and triggers 4–7, stick clicks 10–11, the directional pad 12–15 and the sticks axes 0–3. The browser chooses whether a device has that mapping and chooses its identifier. [MDN](https://developer.mozilla.org/en-US/docs/Web/API/Gamepad_API/Using_the_Gamepad_API) notes that a page may not see a connected controller until the player moves it or presses a button with the page visible. Read current states each frame, find button edges, and clear or stop held actions on a disconnect or focus loss. A device name can suggest labels, but cannot prove the layout; an unknown name needs generic labels. An empty mapping is not proof of standard positions.

| Candidate | What it provides | Fit here |
| --- | --- | --- |
| [Native Gamepad API](https://developer.mozilla.org/en-US/docs/Web/API/Gamepad_API/Using_the_Gamepad_API) | Browser polling and connection events, no package | The existing `components/games/pad.js` already normalises the site's snapshots. It still needs the site's own focus, mode and dialog rules. |
| [joypad.js](https://github.com/arunmichaeldsouza/joypad.js) | MIT, dependency-free event wrapper for buttons, axes and vibration | Convenient event interface, but does not replace mode arbitration between a running world and the shell. |
| [gameController.js](https://github.com/alvaromontoro/gamecontroller.js) | MIT, dependency-free Gamepad API wrapper with configuration | Another way to wrap polling; the site's existing snapshot consumers would still need adapting. |
| [Gamepad UI Engine](https://github.com/julian-er/gamepad-controller) | MIT, spatial and grid UI navigation with a focus lifecycle | Relevant to DOM navigation, but it owns an input lifecycle too; integrating it alongside world polling requires explicit ownership to avoid two handlers acting on one press. |
| [KeyActionBinder](https://github.com/zeh/key-action-binder) | MIT, named keyboard and gamepad actions with dead zones | The project is archived. Its action-based interface is useful precedent, but adding it is not necessary to retain the site's existing bindings. |

None of the wrappers can overcome an OS or browser that does not expose a controller. A mocked browser gamepad verifies the site's reactions, not USB or Bluetooth compatibility on physical hardware.

## Games and interaction

[Rockstar's Red Dead Redemption 2 manual](https://media-rockstargames-com.akamaized.net/rockstargames-newsite/img/manuals/en_us/RDR2-PC-MANUAL-EN.pdf) separates an unarmed interaction lock-on from positive, negative and other context-specific actions. The controller pattern uses a held left trigger to focus on an NPC, then offers available actions ([RDR2.org](https://www.rdr2.org/wiki/nonplayable-characters-npcs/)). Rockstar's [update notes](https://support.rockstargames.com/articles/MCIMvsDlmF0yzh3oTSiip/red-dead-redemption-2-title-update-1-03-notes-ps4-xbox-one) describe fixes for interacting through walls and repeatedly triggering NPC actions: distance, visibility, state and action edges matter as much as the button layout. The site's existing NPCs and dialogue determine which actions can actually be offered; the pattern does not imply RAGE engine behaviour.

[The Last of Us Part I](https://blog.playstation.com/2022/08/26/the-last-of-us-part-i-full-list-of-accessibility-features/) offers hold or toggle for actions such as aiming and sprinting, controller remapping and camera assistance. [Ghost of Tsushima](https://blog.playstation.com/2021/07/01/ghost-of-tsushima-directors-cut-arrives-on-ps5-and-ps4-consoles-on-august-20/) added alternate layouts and optional target lock-on. Microsoft's [input accessibility guidance](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/107) recommends alternatives to prolonged holds, rapid presses and simultaneous inputs. A contextual focus control should therefore be discoverable, show available actions, prevent a press from also activating a world action, and provide a single-press alternative where possible.

## Checks

Exercise both named controller layouts and an unknown identifier, connection after load, an idle stick, edge versus hold, disconnect and reconnection, focus loss, menus and dialogs, navigation back to a running world and existing keyboard and touch controls. A real DualSense and Xbox One on each supported browser and transport remain the way to verify actual device exposure and labels.
