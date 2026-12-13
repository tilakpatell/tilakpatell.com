# The phone’s own place: the Vault

2026-12-13. The owner: “move [the] phone to a proper area/planet or pocket universe that’s locked … It needs to be away from home and not so close and proper.” Then: “make a spec and idea of what you want.”

## What is wrong today

The phone that opens the locked world (`src/components/universe/phone.js`, drawn by `src/components/dickansh/galaxyPhone.js`) floats 990 from the home sun, a third of a reach past the belt: the first loose thing a new pilot meets, beside the site’s own résumé and projects. It is a handset adrift, with no place of its own: nothing holds it, nothing names it, and nothing about it says locked but the padlock painted on its screen. It is on no list, so moved far off as it is, nobody would find it again.

## The idea

A pocket of space, sealed. **The Vault** is a small dark sphere far out in the Core, bound in three slow hoops like a gyroscope, with the phone hanging at its middle, still lit, still at 12 %. The sphere is the pocket’s skin and it is shut: a ship glances off it, as off any world. The phone is its lock. Come up to the skin and the phone asks for its password; the right one takes the ship through, to where the phone always led. The wrong one, or none, and the Vault stays what it looks like: a locked thing out in the dark that someone left.

So the three things asked for are one place: an area of its own (a wonder on the map, named, with a far star to steer by), a pocket universe (what is inside is not on this map at all), and locked twice over (a solid skin, and a password).

## The design, by part

### Where it is

34,500 from the home sun, where it was 990: thirty-five times as far, two minutes on the pulse drive, one at super speed, a jump away. The spot is chosen by rule, and `phone.test.js` holds each:

- **Far from home**: past twenty-five times the home system’s radius (`HOME_RADIUS`), out where the drive is fully open and the ceiling fully lifted.
- **Inside the Core**: short of the Wanderer’s ring (40,000) and the ice rim (48,000), past Glacia’s ring (26,500), so it is in the main map’s own space, on the Core’s chart, and no world that goes round the home sun sweeps it.
- **Off every way out**: 20° from the nearest straight line from home to a world, a wonder or the Curve, so no trip passes through it. It is the emptiest bearing the Core has.
- **Displacing nothing**: the generator fills the Core too and keeps three reaches clear round every hand-made place (`expanse/gen/keepOuts.js`). The nearest generated thing is 7,600 off and the nearest generated system 15,000, so nothing main made is unmade or renumbered and `expanse/shared/links.test.js`’s digests stand untouched.
- **Clear of the Maw**: 41,000 from where it roams, on the far side of the Core from it.

Laid at `[28260, 300, 19788]`: bearing 35°, a little above the disc.

### What it is on the map

A row in `deep.js`’s `WONDERS`, of a new kind, `vault`: `{ id: 'vault', kind: 'vault', name: 'The Vault', r: 120 }`, solid. Being a wonder gives it everything a place has, by the code that already gives it to the others, with nothing special-cased: a solid the ship glances off and crashes into at speed, a goal the autopilot parks at, a row on the nav map (type “Sealed pocket”), a mark on the Core’s chart, a far star in the sky that J jumps to, a name over it as the ship comes near, and a line from each crew the first time they see it.

Two lists leave it out, on purpose: it has **no lane** (`lanes.js`, `waypoints.js`: the lanes join the places traffic goes between, and nothing trades with a locked box), so the lane graph is as it was; and it is in **no neighbourhood**.

What it leads to stays told nowhere. `phone.test.js` still fails on any file outside the phone’s own few that names it; the Vault’s words say only that it is sealed.

### How it looks

Drawn in code, no new asset, by a new `universe/vault.js` that `phone.js` puts round the handset (so `scene.js` still makes and steps one thing):

- **The skin**: one sphere, its radius the solid’s. A shader: almost clear face-on, so the handset inside reads from any side, brightening to an amber rim at the grazing edge, with a slow drift of the same fire the lock screen swirls. Additive, no depth written, one draw.
- **The hoops**: three bands of dark iron hugging the skin at three tilts, each turning slowly on its own axis, studded with small warm lamps. One instanced draw for the bands, one for the lamps, which are what is seen to go round: the hoops’ planes stand, so two never close on each other.
- **The handset**: as it is (`galaxyPhone.js`, untouched), at the middle, turning and bobbing as it did.
- **Far off**: the map’s own far star for a wonder. The Vault’s own group is drawn only within 7,000 of the eye, so it costs nothing from home.

Three draws and about 9,000 triangles more than the handset alone, only while near; measured with `renderer.info` and given in the pull request. With motion reduced the hoops and the handset stand still.

### The lock

`PHONE` keeps its shape, `{ at, scale, reach, touch }`, read from the Vault’s row, and gains `skin` (the solid’s radius) and `show` (how near it is drawn at all):

- `reach` (seven of the skin’s radius, 840): inside it the prompt reads “Unlock the phone” and E, G or Enter asks for the password. A ship the autopilot or a jump parks at the Vault is inside it, so arriving is enough. The park is six radii out, 720 (`deep.js`’s `VAULT_PARK`, which `ship.js`’s `parkAt` reads from the solid), because from a wonder’s own park the ship sat under the hoops with the skin past every edge of the view (seen in the browser, and moved). Its reach, where the drive comes down, is three radii: 20 s at the boost from there to the skin.
- `touch` (a quarter of the skin’s radius past it, 150): a ship flown at the skin is asked once before it meets it, as it was when flown into the handset.
- A click picks the handset only from inside `reach`; from further off a click on the Vault is a click on a wonder, and flies there. (Today a click within 22 px of the handset’s middle opens the lock from anywhere on the map, which was right for a thing found by accident beside home and is wrong for a destination.)

The dialog (`PhoneOverlay.jsx`, `PhoneLock.jsx`), the password’s keeping, the saffron way through and the page behind it are unchanged.

### The crews’ words

One short exchange a crew (`crews.js`: the cruiser, the X-wing, the Falcon, the RV), in each crew’s voice and the site’s own words, on first sight of it.

### The name

“The Vault” is the neutral name the public code carries. `docs/health/RULES.md` keeps private names out of the repository; if the owner wants the place called by a name of their own, it belongs in the sealed value’s `names` (a new key, read once the phone has been unlocked on a visit), which is a change after this one and is written in the hand-off.

## What is tested, and how it is checked

- `phone.test.js`, rewritten: each rule under “Where it is” as its own test; the handset fits inside the skin; a parked ship is inside `reach`; `touch` is outside the skin and inside what un-asks it; the Vault is a wonder and a destination, and still no universe, no tour stop of its own page, and named in no file but its own few.
- `vault.test.js`, new: the hoops’ plan (three, distinct tilts, hugging the skin, inside the solid’s reach), pure numbers.
- `waypoints.test.js` and `links.test.js` pass unchanged, and `lanes.test.js` with the Vault named among the places added since its fingerprint was taken: that is the proof nothing moved. `ship.test.js`’s flight to every wonder parks at the Vault’s own distance.
- `nav.test.js`, `chart/groups.test.js`, `chart/NavChart.test.jsx`, `crews.test.js`: the lists that name every wonder gain one.
- In a browser, `/universe` on a desktop and a tablet: jump to the Vault, see it from the park, bump the skin, open the lock by key and by click, wrong password, and the ship flown away again. Screenshots looked at; draw calls and triangles read near and far.
- The five gates of `docs/SESSION.md`.

## Not in scope

- Anything inside `src/components/dickansh/` (nine open pull requests hold that folder): the lock’s dialog and the world behind it are as they are.
- A private name for the place from the sealed value (above).
- A way back out to the Vault from the locked world: leaving it goes where it goes today.
- Sound of its own (a hum by the skin), a generated model for the hoops, and a place for it in the tours: each a line in the hand-off’s “Left”.
