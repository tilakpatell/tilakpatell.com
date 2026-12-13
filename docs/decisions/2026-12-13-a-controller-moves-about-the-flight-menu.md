# A controller moves about the flight menu on the page’s controller focus

## Context

A controller flew the whole ship, but the flight menu’s tabs and buttons were said to want a pointer or the keys, and the Cargo tab now holds the orders, the aids and the patch. The page already had a controller focus of its own (`games/PadNavigation.jsx`, the shell’s), which takes the pad whenever a dialog is up, and the flight and ground menus are dialogs (the HUD kit’s `PauseMenu`). So the D-pad already moved focus there and A pressed. A walk through the menu with a pad, in a browser, found what was missing. The bumpers did nothing. The nearest control had no notion of a row: right from a Hangar chip went down to the foot’s Back to flying, and right from a full-width line went up to a tab. B from a Hangar page shut the whole menu, because the scenes’ own pad poll still shut it on B under the page’s Escape. A control a press took away as the page drew again (a Hangar page opened) left focus outside the dialog. And the flight’s last reading went stale while the menu held the map, so the B or A that shut it could reach the flight as a press. A walker of the menu’s own beside the page’s was the first plan, and was dropped once the page’s was found.

## Decision

The flight and ground menus are walked by the page’s controller focus, made better for every dialog:
- **The nearest control** (`padFocusNavigation.js`’s `nextFocus`): up and down go to the next row that way and its control nearest across; left and right go along the row, and at its end to a control wholly past its edge within 45° (a column beside it), else round the row, else nowhere.
- **The bumpers** step a dialog’s first tablist (`tabStep`): the menu’s tabs, not a tab’s own pages.
- **B** presses the dialog’s innermost way back marked `data-pad-back` (`backOf`: a record’s Back, the Hangar’s Overview from one of its pages), else sends Escape to it as before.
- **Focus fallen out** of a dialog comes back at its tab panel’s first control (`restartAt`).

The universe and galaxy scenes’ pad poll no longer shuts the menu on B, and keeps the flight’s last reading up while the menu holds the map. Keys and touch are as they were, Escape shutting the menu from anywhere. The dock’s side panel is the next round: it is no dialog, and while docked the D-pad is the jump, the scan, the seat and the map.

## Consequences

`scripts/menu-pad-check.mjs` walks it in a browser, at a desktop’s size and a tablet’s:
- Start opens the menu, and RB and LB change tab, round the ends.
- The D-pad goes down the Cargo tab past the fold to an order’s Take, in view, and A takes it.
- A Hangar page is opened, and B backs out to the overview, then shuts the menu.
- A slider is turned with right.
- Escape works after.

The shell’s classic pages keep their two-column moves: at a row’s end the 45° rule takes a column beside it before going round the row (the projects page’s foot, measured), and the shell’s own pad checks (the Invincible page’s, the Minecraft tribute’s) pass as they are.

## Revisit when

The dock’s panel takes the pad (lane F1’s next), a dialog wants its own bumpers, or a way back needs more than the innermost marked one.
