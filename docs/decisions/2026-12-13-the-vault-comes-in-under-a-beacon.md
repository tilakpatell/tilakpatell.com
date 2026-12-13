# The Vault comes in to a short flight from home, under a beacon

## Context

[The Vault](2026-12-13-the-phone-hangs-in-a-vault-far-from-home.md) was laid 34,500 from the home sun, two minutes on the drive, on the Core’s emptiest bearing. It was on the nav map and had a far star, and still the owner, the same day: “i dont want the phone super far from the sun and we can’t find it make it easy to find just hard to get in and not near home”.

So three things are asked of where it stands: not beside the stations (it floated 990 out, a third of a reach past the belt, and that was too near), not far, and found without being told where to look. Being on a list did not make it found: from home it was a point among the stars.

## Decision

The Vault stands **3,600 from the home sun**, on the same bearing (35°): five of the home system’s radius, so out of it, where the drive is open and the ceiling lifted, and a quarter of a minute’s flight from its edge. A **beacon** stands through it: a column of its own amber light from its two poles, 1,300 up and down, to deep space’s ceiling and past it (`vault.js`’s `BEACON`).

- **Found by eye.** The skin and the beacon are drawn from 16,000 off (`PHONE.far`), which is all of the home system and well past; the beacon is six pixels wide and most of the view tall from the home sun. The hoops and the handset are drawn from 2,600 (`PHONE.show`), where they can first be made out.
- **Hard to get in** is as it was: the skin is solid and the phone wants its password. Nothing about the lock changed.
- **The beacon gives way beside the Vault**: an eighth of its light from the park, and none of it across the skin, where it stood in front of the handset as a pillar (seen in the browser, and changed).
- **It unmakes nothing.** The generator keeps 8,000 clear round home (`HOME_KEEP`), and all of the Vault’s keep-out is inside that; `links.test.js`’s digests stand.
- **Off every way out**: 1,200 clear of the nearest straight line from home, Glacia’s, with its reach to spare.
- `deep.test.js`’s rule that a Core wonder is 12,000 and more out now leaves the Vault out, by name of its kind.

## Consequences

- From anywhere in the home system the Vault costs two draws (the skin and the beacon), where it cost none; four more with the handset’s own from 2,600 in.
- A new pilot sees an amber column off home on the first flight. It says nothing of what it is; the nav map says “Sealed pocket”.
- The earlier decision’s rules of where it stands (past 25 home radii, 5,000 off every way out) are answered by this one; its skin, its hoops, its lock, its park and its place on the lists stand.
- Seen in software GL only.

## Revisit when

- The owner wants it nearer or further, or the beacon brighter, dimmer or gone.
- Something else is laid on the 35° bearing within 6,000 of home, or a way out moves within its reach: `phone.test.js` fails by name.
