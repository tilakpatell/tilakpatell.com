# Projects’ page screen is never drawn, and would share its wall with the name board

Found reviewing the stage for Home (2026-12-15), read from the code and not changed: `places/homeDress.js` puts every station’s page screen and its frame in a room called `screen` (`inRoom('screen', …)`), and Projects has none: its `screen` is in `bay`, on the hangar’s back wall (`home/projects.js`). So once the dock streams its rooms the dress’s screen (the Projects page going slowly down a 10 by 6.25 m picture) is never shown, while the `page` spot before it still answers E and R. What a visitor sees there is the reference’s own name board, which is what the owner’s hangar picture shows (`docs/superpowers/evidence/home-landing-bays/14-the-hangar-lit.jpg`).

It was left as it is because showing the dress’s screen would cover his name board, and the two are on the same plane (`home/station/projects/worldHangar.js` signs the wall at `HANGAR.board`, where `projects.js` hangs the screen): shown, they would flicker through each other. To settle it, either way with a test:

- keep the name board as the way in (today’s picture): do not build the dress’s screen for a station whose screen is its own sign (a `screen.own` on the module), so nothing hidden is made; or
- show the page: `inRoom(sp.room, …)` and `showsFn(sp.room)` in `homeDress.js`, the screen stood 6 cm off the wall, and the reference’s sign moved or dropped there.
