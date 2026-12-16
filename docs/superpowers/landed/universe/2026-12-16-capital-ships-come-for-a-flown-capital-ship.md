# Capital ships come for a flown capital ship

On 2026-12-16, `claude/capital-attack-flown` (from `main`) gave the rules for the owner's "make it so capital ships attack vader not small squadrons too" outside a battle (inside one, #3041 turns the battles' heavy guns on you).

- `src/lib/capital/attackFlown.js`, pure and unit-free: `standOffAt(foe, flown)` holds a foe on the flown ship's beam, on the side it is already on, at `ATTACK.standOff × ATTACK.range`; `capitalAttack(foes, flown, dt)` fires one shot each `ATTACK.reload` seconds from each foe within `ATTACK.range`, from its gun nearest the flown ship (or its middle where it has none), led on where the flown ship will be (`lib/combat/aim.js`'s `lead`) and scattered within `ATTACK.spread` of its radius. Six tests.
- Split agreed with the space-combat lane (session_01HdSkfBJRcRpdqXHDnTE7rj): it wires a small capital-foes system of its own into the map's scene (not the hunters) and takes these shots; this lane keeps the rules.
- The numbers (range 6,000, reload 4 s, spread 0.6, bolt speed 600, stand-off 0.6 of range) are first guesses in the scene's units, to be tuned when it is wired.
