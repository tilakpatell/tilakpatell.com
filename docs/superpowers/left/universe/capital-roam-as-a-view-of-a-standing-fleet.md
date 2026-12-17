# The map’s roaming capitals as a view of a fleet standing at a system

2026-12-17, after `src/components/universe/capitalRoam.js` came to lay its foes by the line. What it needs to become a view of a fleet that already stands at a system (`src/lib/capital/deploy.js`, `src/components/universe/fleets.js` and `src/components/galaxy/fleets.js`; the engagement’s design §5c, owed by #3298):

- **Its arrival rule.** Today a side comes `ROAM.first` seconds into her flight, then every 90 to 150 s, out of nowhere, `ROAM.most` at most. Near a system with a fleet whose row reads foe to her crew (`readFor`), the fleet is already there, laid by `standAt`, and nothing need arrive; away from any, the arrival rule stays, and its arrivals come in by a jump of their own (the ships, animations and effects lane’s), not in place.
- **Its foes.** Each foe holds its own hit points (`hpOf`) and is struck as a capsule: the engagement’s ships, with their systems and sections from their parts rows and struck by their boxes (design §1, §2), replace them.
- **Who comes.** `sideAgainst` is a fixed set of the Empire’s kinds; it is the map’s crews read through `sides.js` once the map knows the flown crew’s side.
- **Its manoeuvre.** Each ship eases to its place in the line; the captains (the engagement builder’s captain.js, to come) take over when they land.
- **The page.** `docs/architecture/universe-fight.md` stands at 63,969 bytes of its 64,000 with this branch and #3348 and #3352: the next entry splits it along its groups (`docs/DOCUMENTING.md`, “A page fits one read”).
