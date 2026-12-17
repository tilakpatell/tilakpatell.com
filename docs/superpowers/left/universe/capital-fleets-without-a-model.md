# Capital fleets without a model

2026-12-17, after `src/lib/capital/deploy.js` and the two tables of fleets (`src/components/galaxy/fleets.js`, `src/components/universe/fleets.js`). A fleet stands only where every kind in it has a model that loads (`src/data/fleetTris.json`, measured by `scripts/fleet-tris.mjs`); a kind built in code from boxes (`src/data/hulls.js`’s `code: true`) is not a model, on the owner’s word (“no polygons and low models”). These cannot stand yet:

- **The universe map’s fandoms’ capitals.** Their fleets wait for models made at their true lengths (the scale rule, #3001, 7796900147), ordered from the models manager on the owner’s desktop. Each hull, its length on the ruler (`src/data/hulls.js`) and where its fleet would stand on the map (`src/components/universe/universes.js`’s place, its own fleet table today):

  | hull | metres | today | stands at |
  | --- | --- | --- | --- |
  | `federation` | 300 | built in code (`fleetRickmortyFoes.js`’s family) | `rickmorty`, the Galactic Federation’s patrol |
  | `fedcruiser` | 600 | built in code (`fleetRickmortyFoes.js`) | `rickmorty`, the Federation’s garrison |
  | `fedbattleship` | 1,400 | built in code | `rickmorty`, the Federation’s flagship |
  | `councildread` | 1,200 | no model (flies as `councilship`) | `rickmorty`, the Citadel’s guard |
  | `madrigal` | 400 | no model (`fleetBreakingbad.js`’s, built in code) | `breakingbad`, the cartel’s patrol |
  | `superlab` | 1,000 | no model (flies as `madrigal`) | `breakingbad`, the cartel’s garrison |
  | `hacienda` | 1,100 | no model (flies as `lowrider`) | `breakingbad`, the cartel’s flagship |

  Each is an estimate in its row of `hulls.js` (its `source`); a model is made to that length, nose along −z, and its row in `src/components/galaxy/models.js` added, after which `node scripts/fleet-tris.mjs` measures it and its fleet’s row can stand.
- **Cuts not in this checkout**: the Ultra and High near files of `venator`, `moncal`, `providence` and `corvette` are kept on the bucket, so `fleetTris.json` writes them `absent`, and a fleet’s cost at those levels counts their far cut as a floor (`fleetCost`’s `unmeasured`). Measured where the files are (`node scripts/fleet-tris.mjs` on a checkout that has them), the budget test holds the true sum.
- **The Mon Calamari cruiser** has a model but no parts row, so no true beam: `layLine` refuses her (`left/universe/the-capital-line-is-owed-a-proof-and-a-row.md`), and the Rebellion’s and the New Republic’s fleets stand without her.
