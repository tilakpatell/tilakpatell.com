# N64 toolbar controls

The browser check loaded the local N64 Controller Test ROM in the pinned EmulatorJS 4.2.3 core on the standalone route and in the island overlay. For the overlay check, the test places the avatar at the giant console, opens it through the normal on-screen prompt and supplies one controller to the top document and its same-origin emulator frame. Both Xbox and DualSense standard-layout pads were present before startup and assigned to Player 1.

| Input | Result in the running emulator |
| --- | --- |
| D-pad down, D-pad right, south face button and Start | Focus stayed on the game. The native toolbar did not take directional input. |
| Pointer on native Pause and Play | The emulator switched to its paused and running states on both layouts. |
| Enter or Space on focused native Play/Pause | The button activates and its replacement takes focus. Both controller profiles passed the checks for Enter to resume and Space to pause and resume, including verification of the real emulator pause flag. |
| View / Back in the island overlay | Focus stayed inside the running emulator while the button was held. |
| Hold both stick buttons from the overlay | Both controller layouts dismissed the iframe and returned to the same island route. Earlier rendered checks also verified fullscreen return and suppression during remapping. |

The wrapper now tells players how to reveal the toolbar and find Controls. The ROM, save/load dialogs, netplay and the remapping interface keep their native input bindings. This run exercised Pause and Play. Existing gameplay and return evidence is in [the controller audit](README.md).

Run `node scripts/n64-toolbar-check.mjs <path-to-homebrew.z64> [server-url]` against the Vite development server. The default server is port 5422. The ROM is supplied locally.
