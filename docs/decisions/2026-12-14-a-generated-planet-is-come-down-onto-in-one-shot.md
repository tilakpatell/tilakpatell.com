# A generated planet is come down onto in one shot

## Context

Diving into a generated planet on the universe map ended in a cut: the dive whited out, the map's world was freed, the flight's page mounted, and a loading card (“Coming down over …”, a percentage) stood over the cloud's colour while the flight's world was built. Filmed in software GL the card was still up 22 s after the hand-off. The owner asked for no loading screen there, and for the way down to be the planet's own air (Astra's profile: pressure, column, cloud, haze, jet, composition).

The runtime could already build one world while another draws (`rt.handover`, the galaxy's way onto a surface).

## Decision

The map makes the flight's world behind the dive. As the air takes the ship, `landing/descent.js` asks the flight's face for the world (`link.world`) and hands the runtime over to it with the dive held: the ship goes on down through its planet's cloud (`entry.js`'s `descentFx`, the murk `reentry.js` draws round it) for as long as the build takes. When the world is built the cloud thickens whole, the runtime swaps, and the flight's page adopts a world already drawing. The flight's page shows no loading card when it is come to from the map; a quiet line appears only after six seconds, for the route opened without the hand-over.

What the cloud is comes from one place, `src/lib/space/descentAir.js`, read off the same Astra profile the flight's sky, weather and ground are made from: an airless world has no burn and no deck, a thin one a faint burn, a jet stream gusts.

## Consequences

- No card between the map and the ground; the wait is flown through. A slow machine holds in cloud longer rather than reading a number.
- Two worlds are in memory while the flight builds. Touch screens (tablets) keep the old way, the route and its cover, until that is measured on one.
- A hand-over refused or failed (the other backend, a build that throws) falls back to the route, and the page's cover and falling cloud, as before.
- The flight's face lends three more things (`air`, `world`, `ahead`); the flight is still removable, the map falling back to its route's own dive.

## Revisit when

A tablet is measured holding both worlds; or the build is fast enough everywhere that the hold is never seen and its murk can go.
