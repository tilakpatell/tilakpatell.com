# The Experience station is the owner’s hall of roles, on the built kit, its bay a ship’s true size

## Context

The owner built his own Experience station beside Projects and Home (branch `claude/hangar-source` at `7cff4296`, `hangar-source/app/js/stations/experience*.js`) and asked for every hangar to be his (2026-12-14: “This is for all of the different hangars.”), converted one for one onto the site’s system. On 17 Dec he said of the stations: “the UX for space stations suck and also they need more photoeslasim and better assets for the space station and need to be in scale”. The lane’s measure (pull request #3326) found the site’s Experience flying a ship into a hung bay about 400 m across and walking you out into a room 40 by 28 m under 14, on a lift 18 m across that a 35 m freighter overhangs by 8.4 m at each end.

His bay is drawn round a twelve-metre fighter (40 by 28 m under 14, a mouth 32 by 11). Home’s port settled how a bay of his is grown to a ship’s true size ([its decision](2026-12-15-the-home-station-is-the-owners-concourse.md)); his Experience bay has the same shape, its mouth and the lobby’s wall facing each other across the room.

## Decision

- Experience is his station, converted onto the kit (`home/station/experience/`), replacing the hall of roles built on the shared spine. Its bay is Home’s: his back wall, where the lobby leaves, at z 0, the mouth out to z −104 and the side walls 16 m each way, nothing scaled; every room behind it is where he put it.
- Every word of the roles is read from `src/data/roles.js`, never his `content.js`; a plaque says a role’s whole summary, its body stepped down until it fits, where his cut it at 120 characters; the lectern’s sheet says the three questions whole, where his cut each at 44.
- His cards are the dock’s: a case, a plaque and a mark open their role’s card, a panel of tools its tools (`homeWords.js`’s slots), and what else he made usable says his card’s words as a line. His slides on the screen are the dock’s own screen, the Experience page itself. His three questions are the site’s (`experience/quiz.js`), asked at his lectern.
- What a visitor could do in the old hall is kept in his rooms: the museum-goers, unchanged in what they say; the passport at each case, with his ring over it lit once read; the docent’s tour, its round his nave; the three questions; the board in his lobby.
- It lights itself, a rig a room, as Projects and Home do: the light lane’s rows for the old hall (a spot a case, a spot a dais, the timeline’s strips) are gone with it.
- His radar, headphones and turbine (on his branch, 2 to 3 MB each) are not copied: the hall’s matched Meshy set of the same three, already in the repository at every level’s cut, stands in their place.
- Its ships land in its own hangar now (`berth`). Its hull on the map (`hull`, `stand`, `universe/homeHull.js`’s row) waits for pull request #3268, which changes those files.

## Consequences

- A person, a door and a freighter are in proportion in Experience’s bay as in Home’s and Projects’.
- The old hall’s code (its nave, dioramas and wings drawn in a bag a room) is removed; its docent, tour and quiz stay, pure and tested, and run in his rooms.
- Until #3268 lands, the map still shows the old bay hung under Experience’s body, and the blink at the door’s field carries you from it into his bay.
- The shared lamp tests that used Experience as their station with light rows now use Contact.

## Revisit when

The owner says otherwise of the bay’s wall or the cut summaries; #3268 lands (the hull’s row is added then); or the kit’s photoreal pass changes the materials his rooms wear.
