# The planet flight’s screen is clean

On 2026-12-15, `claude/flight-hud-clean` cleared what the planet flight (`/fly/<world>`, and the Astra-hosted flight over a planet, which is the same page) drew over the picture. The owner: “Get rid of the annoying ass non ux designed gui for planet flight and stuff”, and “by planet flight i mean like when its flying on a world”.

While flying, the screen now holds the speed and the height in one small chip at the foot’s left (the kit’s chip glass, figures in its number face), L to land where landing applies, the one toast top centre, and the one Menu top right. The HUD wears the kit’s own look; the white “snow” skin is gone.

Gone from view: the “Planet flight” eyebrow and the planet’s name card (the name is an `sr-only` h1 and the world menu’s title), the climb, the heading, the Hover and Burn tag and the bar to orbit (`hudNumbers.js` deleted), the minimap disc, the Build turret and Take down prompts while flying, the event line with its countdown, and the life’s second line of glass (`LifeLine.jsx` deleted).

Folded away: the planet map is M or the Menu’s Map (`aria-keyshortcuts="M"`); the turret is B and X or the Menu’s two items; an event as it starts and the life’s news (“Patrol inbound”) come through the one toast (`flightToast.js`, pure and tested; `FlightToast.jsx`); a quake’s reading shows only while a quake you asked for runs. A waypoint picked on the map keeps its one line at the top’s middle. The controls are said once, the first flight in a browser, as a toast (`controlsOnce.js`, tested), and kept in the Menu’s Controls and on ?. The guide’s touch rows and tips say where everything went. On a tablet the thumbs are the stick and the throttle, as before; on foot the look pad.

Kept as they were: everything landed and on foot (G, T, S, H, X, F, the way back to the ship, the contact line), the loading veil and cover, the name plates over people and the other pilots’ quip bubbles in the scene, and how anything flies. The space map’s HUD (`src/runtime/hud/flight/`) and the lock-on are not touched.

Checked: the flight’s suites and the guide’s, and the five before a push. Old and new side by side at Ultra on the owner’s desktop was asked for, not yet seen.
