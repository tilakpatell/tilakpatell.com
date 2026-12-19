// Every capital gun's place held to the two tests the capital ships manager set (#3001, 7799913474): a level footprint
// and a clear arc (./capital/places.mjs, tested). Read from the hulls' own files, no render:
//   - the gun kit's places on its ten ships (src/components/galaxy/capitalKitMounts.js), each measured where it stands;
//   - the Star Destroyer's eight heavy houses (lib/capital/destroyerHardpoints.js's HARDPOINTS, 26 m), on her drums;
//   - her two ion and four point-defence guns: from where lib/capital/batteries.js's layoutFor puts them, the nearest
//     place within reach that passes both tests (ion within 40 m, point defence within 160 m), for her table of guns.
// Writes scripts/capital/places.json (what ./capital/placesHeld.test.mjs holds) and prints her six places.
//
//   node scripts/capital-gun-places.mjs
import { writeFile } from 'node:fs/promises';
import { blockedShare, fieldOf, findPlace, footprintRise, KIT_KIND as KIND, near, REACH, TALL } from './capital/places.mjs';
import { trianglesOf } from './capital/hullMesh.mjs';
import { KIT_MOUNTS } from '../src/components/galaxy/capitalKitMounts.js';
import { HARDPOINTS, TURRET } from '../src/lib/capital/destroyerHardpoints.js';
import { layoutFor } from '../src/lib/capital/batteries.js';

// the kit's sizes on her (the look of 7799891072, ruled in 7799913474): ion 14 m, point defence 5 m
const SIZE = { ion: 14, defence: 5 };
const REACH_TO = { ion: 40, defence: 160 };
const TALL_OF = { heavy: TALL.house, ion: TALL['ion-cannon'], defence: TALL['point-defence'] };
// (the same nose as galaxy/models.js's table, which scripts/capital-kit-mounts.mjs keeps in its PLAN)
const NOSE = { lightcruiser: -Math.PI / 2, hammerhead: Math.PI / 2 };
const r3 = (v) => Math.round(v * 1000) / 1000;
const r1 = (v) => Math.round(v * 10) / 10;

function measure(mesh, at, width, kind, tall) {
  // (the same triangles ./capital/places.mjs's passes reads: a column round the place, at any height)
  const local = near(mesh, at, REACH * width * 1.5, { column: true });
  return { rise: r3(footprintRise(local, at, width, tall * width)), blocked: r3(blockedShare(local, at, width, fieldOf(kind, at))) };
}

const out = { kit: {}, destroyer: { houses: {}, places: {} } };
for (const [ship, mounts] of Object.entries(KIT_MOUNTS)) {
  const mesh = await trianglesOf(ship, NOSE[ship] ?? 0, { instances: true });
  out.kit[ship] = mounts.map((m, i) => ({ i, gun: m.gun, at: m.at, ...measure(mesh, m.at, m.size, KIND[m.gun], TALL[m.gun]) }));
  console.log(ship, out.kit[ship].map((p) => `${p.rise}/${p.blocked}`).join(' '));
}

// her own file, in her metres: bow −z already, so no turn (a nose of −π cancels the loader's half turn)
const hull = await trianglesOf('destroyer', -Math.PI, { file: 'public/models/imperial/star-destroyer.glb', fit: false, instances: true });
for (const [id, at] of Object.entries(HARDPOINTS)) out.destroyer.houses[id] = { at, ...measure(hull, at, TURRET.span, 'heavy', TALL.house) };
for (const b of layoutFor(1600, { heavy: 0 })) {
  const width = SIZE[b.kind];
  const from = [b.at[0], 0, b.at[2]];
  const at = findPlace(hull, from, width, (p) => fieldOf(b.kind, p), REACH_TO[b.kind], TALL_OF[b.kind] * width);
  out.destroyer.places[b.id] = at
    ? { kind: b.kind, size: width, from: b.at, at: at.map(r1), moved: r1(Math.hypot(at[0] - from[0], at[2] - from[2])), ...measure(hull, at, width, b.kind, TALL_OF[b.kind]) }
    : { kind: b.kind, size: width, from: b.at, at: null };
  console.log(b.id, JSON.stringify(out.destroyer.places[b.id]));
}
console.log('houses', JSON.stringify(out.destroyer.houses));
await writeFile(new URL('./capital/places.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
console.log('wrote scripts/capital/places.json');
