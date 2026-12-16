# Capital ships fire on you when you fly one

On 2026-12-16, `claude/capital-attacks-vader` (from `main`) answered the owner's "make it so capital ships attack vader not small squadrons too": flying the Star Destroyer into one of the galaxy's battles, only fighters and point defence came for you, as the other side's heavy guns chose only among its enemy's capital ships.

- `src/components/galaxy/scene.js` tells the war, a frame, whether the flown ship is a capital ship (`HULLS[kind].metres` at least `CAPITAL_METRES`, 300 m: the Star Destroyer's 1,600); `warfront.js` hands it to the battle with you; `universe/battle.js` keeps it on `b.you.capital`.
- `universe/battleCapitals.js`'s `fireBatteries`: while you are in the battle on the other side and fly a capital ship, each heavy battery counts you as one more of its enemy's capital ships, as likely as any other, and lays its shot on you with a spread as wide as `YOU_CAPITAL.size` (6 map units), a near miss now and then. A fleet's focus (`battleFleet.js`) is left as it was.
- One test in `battle.test.js`: in twelve seconds of a battle, the enemy's heavy guns lay shots on you when you fly a capital ship and none when you fly a fighter.
- Agreed with the space-combat lane (session_01HdSkfBJRcRpdqXHDnTE7rj): capital ships attacking the flown Destroyer are the capital lane's; it keeps to the hunters' pack and the ram.
- Not seen in a browser or on a graphics card; how hard the Destroyer is hit is the war's own `hurt` path, not tuned here.
