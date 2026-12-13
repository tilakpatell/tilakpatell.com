// The living cast's peoples from a CC0 pack, while Meshy's are not yet made
// (the account held 1 credit on 13 December 2026): Quaternius' Ultimate
// Space Kit (CC0 1.0, the owner's copy in the assets release:
// docs/assets/quaternius.md), its enemies for the body plans they cover and
// its ships for their ships, through the same cut as Meshy's
// (scripts/meshy-peoples-fetch.mjs: the tint mask in each material's
// extras, WebP, meshopt, 1.5 MB at most), into
// public/models/universe/peoples/ under the plans' names, each credited in
// public/games/credits.json. A body keeps the pack's own clips in its file.
// Which plan has which, and what is left to Meshy, is PACK below; a Meshy
// model replaces a pack one only where it is clearly better.
//
//   node scripts/assets-fetch.mjs space      (the kit into lab/assets/space/)
//   node scripts/peoples-packs.mjs [plan …]
//
//   PACK[plan] → { body?: { from, height | length, tris, tex, clips }, ship?: { from, length, tris, tex, turn } }
//   packCredit(file) → its row in credits.json (pure)

import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const KIT = join(ROOT, 'lab', 'assets', 'space');
const CREDITS = join(ROOT, 'public', 'games', 'credits.json');

// The kit has a biped, a floater and a swarm; no four-legged hunter and no serpent, which stay
// Meshy's. `clips`: the pack's own, by name, that the plan plays (walk, idle and so on).
export const PACK = {
  biped: {
    body: { from: 'Characters/GLTF/Enemy_Large.gltf', height: 1.95, tris: 5000, tex: 512, clips: { idle: 'Idle', walk: 'Walk', run: 'Run', hit: 'HitReact', die: 'Death', punch: 'Punch', shoot: 'Weapon' } },
    ship: { from: 'Vehicles/GLTF/Spaceship_FinnTheFrog.gltf', length: 1, tris: 3500, tex: 512 },
  },
  floater: {
    body: { from: 'Characters/GLTF/Enemy_Flying.gltf', length: 1, tris: 4000, tex: 512, clips: { idle: 'Flying_Idle', fly: 'Fast_Flying', hit: 'HitReact', die: 'Death', attack: 'Headbutt' } },
    ship: { from: 'Vehicles/GLTF/Spaceship_BarbaraTheBee.gltf', length: 1, tris: 6300, tex: 512 },
  },
  swarm: {
    body: { from: 'Characters/GLTF/Enemy_ExtraSmall.gltf', length: 1, tris: 1600, tex: 512, clips: { idle: 'Flying_Idle', fly: 'Fast_Flying', hit: 'HitReact', die: 'Death', attack: 'Headbutt' } },
    ship: { from: 'Vehicles/GLTF/Spaceship_RaeTheRedPanda.gltf', length: 1, tris: 1700, tex: 512 },
  },
  quadruped: { ship: { from: 'Vehicles/GLTF/Spaceship_FernandoTheFlamingo.gltf', length: 1, tris: 2900, tex: 512 } },
};

export const packCredit = (file) => ({
  source: 'https://quaternius.com/packs/ultimatespacekit.html',
  id: basename(file).replace(/\.gltf$/, ''),
  name: `Ultimate Space Kit: ${basename(file).replace(/\.gltf$/, '')}, one of the living cast's peoples until Meshy's is made (scripts/peoples-packs.mjs)`,
  authors: ['Quaternius'],
  license: 'CC0 1.0',
});

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  if (!existsSync(KIT)) throw new Error('no kit: node scripts/assets-fetch.mjs space');
  const m = await import('./meshy-peoples.mjs');
  const { cut } = await import('./meshy-peoples-fetch.mjs');
  const plans = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(PACK);
  const credits = JSON.parse(await readFile(CREDITS, 'utf8'));
  for (const plan of plans) {
    for (const [what, a] of Object.entries(PACK[plan] ?? {})) {
      const out = join(m.OUT, `${plan}${what === 'ship' ? '-ship' : ''}.glb`);
      const r = await cut(join(KIT, a.from), out, { ...m.PLANS[plan], ...a, pack: true, rig: what === 'ship' ? null : m.PLANS[plan].rig }, { ship: what === 'ship', maxBytes: m.MAX_BYTES, ctx: m });
      credits[`quaternius/peoples/${plan}${what === 'ship' ? '-ship' : ''}`] = packCredit(a.from);
      console.log(`${plan}${what === 'ship' ? '-ship' : ''}: ${r.tris} tris, ${(r.bytes / 1024).toFixed(0)} KB${r.size ? `, ${r.size.join(' × ')}` : ''}`);
    }
  }
  await writeFile(CREDITS, `${JSON.stringify(credits, null, 2)}\n`);
}
