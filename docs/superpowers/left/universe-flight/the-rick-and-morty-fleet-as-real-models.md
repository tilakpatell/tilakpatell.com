# The Rick and Morty fleet as real models, what's left

2026-12-17, the owner: “Some of the rick and morty npc ships and trustuff 100% need to be regenerated at higher textures”. Nearly every ship another pilot flies in the Rick and Morty universe is still put together in code from simple shapes and painted with patterns drawn in code, 64 to 512 pixels wide (`src/components/universe/fleetRickmorty.js`, `fleetRickmortyFoes.js`, `fleetRickmortyFriends.js`, `fleetRickmortyKit.js`, `trafficModels.js`). Each is to become a model file, flown through `glbFleet.js`’s `GLB` table, with the code-built one kept only for a file that never arrives. Branch `claude/ships-rm-fleet-62ccf5`.

In order, by how often the game shows each and by role (lengths from `src/data/hulls.js`):

1. `patrol`, the Federation fighter, 9 m (also `fedcop`). First, made in two generators from the same picture and words to choose the tool.
2. `councilship`, 6 m (also `citadelsaucer`): Rick’s cruiser (`public/games/meshy/cruiser.glb`, 8K) in the Council’s white and teal, in place of today’s `saucer.glb`.
3. `gromflomite`, 8 m (also the kamikaze drone).
4. `gunship`, the Federation’s (also the medic and warden ships). Its 17.4 m is the Star Wars gunship’s of the same name: a length from the show is owed to the one-scale lane.
5. `mortyfighter`, 7 m (also the Morty sharpshooter).
6. `saucer`, the alien family’s, 6 m.
7. `evilmortyship`, `krombopulos`, the bosses: no row in `hulls.js` yet; a length from the show is owed.
8. `squanchship` (10 m), `poopyship` (8 m), the friends on your wing.
9. `hauler` (80 m), `zigerion` (40 m), `gearship` (60 m).

**The show’s designs, not the code’s.** The built `patrol` is a white swept-wing dart with blue strips, the code’s own invention. In the show (Mortynight Run, the Federation chasing Rick at Gearworld) the Federation’s fighters are small dark olive-green insect craft: a beetle-shell hull with maroon ribbing, a grilled canopy, two red eye lights, curved mandible prongs with a comb of spikes under the nose, four rounded engine pods and two horn fins with red lights; its big police ship is a green armoured egg with a car-like cockpit on top, red ring lights, a mandible jaw and two side pods. The built `gromflomite` is a Gromflomite himself on insect wings, not a ship. Which design each kind wears is for the lane’s manager to rule (asked 2026-12-17).

A finished ship: round parts round and edges bevelled; colour, normal, roughness, metalness and occlusion maps with paint at metalness 0 and bare metal at 1, wear where a ship wears; at least a texel for every pixel at the closest a player comes on a 4K screen; glass its own mesh with a pilot inside at 1.8 m; each nozzle real, deep and open with an empty node at its mouth (`Nozzle_1`, `Nozzle_2` …) carrying its radius; wings, pods, guns and engines as named nodes with origins at their joints; exactly its length in metres, declared (`docs/health/SCALE.md`); a Low cut and a far cut of the same ship; the same ship in the Universe, in fights and in the Curve (`src/components/curve/fleet.js`).

Not in this piece: `federation`, `fedcruiser`, `fedbattleship`, `councildread` (capital ships, asked of their lane first).
