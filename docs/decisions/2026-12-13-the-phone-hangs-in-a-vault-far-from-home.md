# The phone hangs in a Vault far from home, and the Vault is a place on the map

## Context

The phone that opens the locked world floated 990 from the home sun, just past the belt, beside the site’s résumé and projects: a loose handset on no list, with nothing about it saying locked but the padlock on its screen. The owner, 2026-12-13: “move [the] phone to a proper area/planet or pocket universe that’s locked … It needs to be away from home and not so close and proper.” The long version is [the design](../superpowers/specs/2026-12-13-the-phones-vault-design.md).

Three ways were weighed. A planet of its own would be a ninth world going round the home sun, with a surface nobody lands on. A pocket universe as the Curve is (a sector of its own behind a portal) is a second map to build and keep for one object. A wonder in deep space is a row in a list, and gets a solid, a goal, a nav map row, a chart mark and a far star from the code every wonder already has.

## Decision

The phone hangs inside **the Vault**: a wonder of a new kind, `vault`, in `deep.js`’s `WONDERS`, 34,500 from the home sun on the Core’s emptiest bearing (35°), a solid sphere of radius 120 bound in three hoops (`vault.js`). The sphere is the pocket’s skin and is shut; the phone is its lock, and asks for its password from beside the skin (`phone.js`). What it leads to is unchanged, and is still told in no file but the phone’s own few.

- It is **on the map**, where the loose phone was on no list: moved thirty-five times as far and left unlisted, nobody would find it again. The nav map says only “Sealed pocket”.
- It is in **no neighbourhood and on no lane** (`regions.js` leaves the kind out): the Core’s beacons and lanes are where they were, and nothing trades with a locked box.
- The spot **displaces nothing** the generator made (`expanse/gen/keepOuts.js` keeps three reaches clear round a place): the first bearing tried, 127°, unmade one generated thing and changed `links.test.js`’s digest, so the bearing was searched for one that changes none.
- A ship **parks at six radii** (720 out, where it fills the view: `deep.js`’s `VAULT_PARK`, a `park` on its solid that `ship.js`’s `parkAt` reads), not at its reach, where it sat under the hoops. Its reach is three radii, not six: the drive is down inside a place’s reach, and six made the way from the park to the skin 49 s at the boost, where three makes it 20.
- A **click** opens the lock only from beside it. From anywhere else a click on the Vault is a click on a wonder.
- The public name is the neutral one. A private name for the place, if the owner wants one, goes in the sealed value’s `names`, never in the code (`docs/health/RULES.md`).

## Consequences

- The home system no longer holds the way into the locked world: a new visitor meets the portfolio’s stations first, and the phone is a trip of two minutes on the drive, or a jump.
- The Core’s chart reads “6 stations, 6 wonders”, and each crew has a line for the Vault.
- Three draws and about 9,000 triangles more than the handset alone, only within 7,000 of it; from home it costs nothing.
- `phone.test.js` holds each rule of where it stands, so a later move that breaks one fails by name.
- `proofs/Proofs/Home.lean` no longer speaks for the phone (its note says so): it does not grow with the home system. The Vault’s own rules are comparisons of fixed numbers, held by tests; no theorem was added.
- Seen in software GL only, on a desktop and a tablet’s viewport.

## Revisit when

- The owner wants it somewhere else, or wants the place to have a surface or an inside on this map.
- A pull request moves a way out, a world’s ring or the Maw’s roam so that `phone.test.js` fails: move the Vault, by the same search.
- The sealed value gains a name for the place.
