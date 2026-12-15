# Planet entry, what's left

2026-12-15. The rules are in `src/lib/land/flight/` (`entry.js`, `bigHull.js`, `launch.js`, tested); `entryShots.js`, the entry’s shots as the load’s picture, waits on branch `claude/planet-entry-shots` for its visual pass. Not yet done:

- Wire `entryAt` into the flight’s descent and climb (`src/components/universe/landing/`, `src/components/expanse/flight/arrive/`): the plasma as a lit shell shaped to each hull, the shake on the camera, the sky and cloud from the world’s own atmosphere, no sprite or card.
- Let the Star Destroyer through `universe/scene.js`’s `outsized` rule only for `canEnter`’s two ways, with the choice at the land prompt; hold with `holdHeight`, set down on `siteFor`’s site with `settle`’s dust, ground shadow and shake.
- The fighter launched from the hold (`launchAt`) flown from the Star Destroyer’s own hangar (`/deathstar/inside?ship=destroyer`), lit as the home hangar is (baked light, bay lights on the hull). The fighter is the owner’s own model: the bf2017 assets on R2 if one is there; otherwise the site’s own, as it is today.
- The shots (`entryShots.js`) drawn on the loading lane’s reveal gate (one hook, agreed by message with that lane), with a skip that still waits on the gate; a picture sheet at Ultra and Low of the launch, the entry, the cloud pass, the held site and both landings, matched against the hangar’s pictures before its pull request opens.
