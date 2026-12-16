// The `refit` job: the ships whose served cut falls short of their PBR maps
// (scripts/ship-audit.test.mjs's SHORT) or lost a layer on the way out
// (docs/superpowers/evidence/ship-pbr/README.md), rebuilt from the owner's
// bucket at their best cut. Only the desktop can: the bucket's keys are the
// runner's (.env), never a cloud session's.
//
//   node scripts/desktop/bf2017-refit.mjs [--dry] [--only venator,lucrehulk] [--no-pr]
//
// Each item is one of three routes (ITEMS):
//
//   layers  a capital already served at max, made again so it keeps every
//           vertex colour and UV set (lib/bf2017-layers.mjs) and so its
//           High, Mid, Low and far cuts carry the hull colour its shader
//           graph binds (GRAPH_MAPS): the Venator and the MC80
//   max     a capital whose top cut is the fleet's 256 one: its kit at the
//           bucket's best (bf2017-fleet.mjs --max), for galaxy/models.js's
//           MAX row once the pull request lands
//   lookup  a ship the site draws from another source: the bucket's
//           manifest searched for a game model of it, and the matches
//           written to the evidence for the owner's choice. Nothing served
//           changes; a ship the game does not have stays as it is.
//
// The Venator's red markings: its hull atlas (the shade and masks) and every
// map its parts name are listed with their channels' means, so the mask its
// graph paints them through can be found without painting them by hand.
//
// Every file made is checked (scripts/model-faults.mjs), published by hash
// (scripts/assets-publish.mjs) and measured (scripts/ship-audit.mjs) before
// the pull request. What is wired into the galaxy's tables is the next
// session's: the pull request says which.

import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runCli, step } from './bf2017-desk.mjs';

// [name, route, what it fixes, the served file it answers for, (lookup) the manifest names to match]
export const ITEMS = [
  { name: 'venator', route: 'layers', fixes: 'its hull UVs (12 of 14 primitives), its lower cuts drawn white, the mask for its red markings', url: '/models/galaxy/venator.glb' },
  { name: 'moncal', route: 'layers', fixes: 'its lower cuts drawn white', url: '/models/galaxy/moncal.glb' },
  { name: 'lightcruiser', route: 'max', fixes: 'the fleet cut at 256 is its top cut', url: '/models/galaxy/lightcruiser.glb' },
  { name: 'lucrehulk', route: 'max', fixes: 'the fleet cut at 256 is its top cut', url: '/models/galaxy/lucrehulk.glb' },
  { name: 'hq/nebulon', route: 'lookup', fixes: 'no metal-rough: its derived ORM map', url: '/models/galaxy/hq/nebulon.glb', find: /frigatenebulonb/ },
  { name: 'tiestriker', route: 'lookup', fixes: 'no normal or metal-rough, 512 colour', url: '/models/imperial/tie-striker.glb', find: /tie_?striker/ },
  { name: 'deathstar', route: 'lookup', fixes: 'no metal-rough', url: '/models/universe/death-star.hq.glb', find: /deathstar(?!_debris)/ },
  { name: 'deathstar-high', route: 'lookup', fixes: 'no metal-rough (its High cut)', url: '/models/universe/death-star.glb', find: /deathstar(?!_debris)/ },
  { name: 'shuttle', route: 'lookup', fixes: 'no maps', url: '/models/galaxy/shuttle.glb', find: /lambda|imperialshuttle/ },
  { name: 'executor', route: 'lookup', fixes: 'no normal, 512 colour', url: '/models/galaxy/executor.glb', find: /executor|superstardestroyer/ },
  { name: 'gozanti', route: 'lookup', fixes: 'no metal-rough, 512 colour', url: '/models/galaxy/gozanti.glb', find: /gozanti/ },
  { name: 'coreship', route: 'lookup', fixes: 'colour only at 512', url: '/models/galaxy/coreship.glb', find: /core_?ship/ },
  { name: 'acclamator', route: 'lookup', fixes: 'colour only', url: '/models/galaxy/acclamator.glb', find: /acclamator/ },
  { name: 'delta7', route: 'lookup', fixes: '512 colour', url: '/models/galaxy/delta7.glb', find: /delta_?7|aethersprite|jedistarfighter/ },
  { name: 'freighter', route: 'lookup', fixes: 'no normal, 512 colour', url: '/models/galaxy/freighter.glb', find: /yt_?2400|outrider/ },
  { name: 'transport', route: 'lookup', fixes: 'no normal, 512 colour', url: '/models/galaxy/transport.glb', find: /gr_?75|mediumtransport/ },
  // (the Star Destroyer the site flies is the owner's own model, public/models/imperial/README.md: its layers
  // are not in the bucket, so the game's own Imperial Star Destroyer kit is looked up, for the owner's choice)
  { name: 'destroyer', route: 'lookup', fixes: 'flat metal-rough, a weak normal, no occlusion', url: '/models/imperial/star-destroyer.glb', find: /galacticempire\/stardestroyer_01\/stardestroyer_hull_01/ },
  { name: 'ig2000', route: 'lookup', fixes: 'colour only', url: '/models/galaxy/ig2000.glb', find: /ig_?2000/ },
];

// the file a capital's route writes, by its fleet row
export const maxFile = (name) => `public/models/galaxy/${name}.max.glb`;

// The commands a route runs, in order, from the job's checkout → [[script, ...args]]
// (the bucket's cached kit under lab/bf2017-fleet/ is removed first, so the
// max cut is made again with its layers rather than taken as it was)
export function stepsFor(item) {
  if (item.route === 'lookup') return [];
  const k = item.name;
  const out = [['scripts/bf2017-fleet.mjs', k, '--max']];
  // (and the lower cuts, which carry the graph's hull colour once made again: the left file's commands)
  if (item.route === 'layers') out.push(['scripts/bf2017-fleet.mjs', k], ['scripts/galaxy-lod.mjs', k]);
  out.push(['scripts/model-faults.mjs', maxFile(k)], ['scripts/assets-publish.mjs', '--only', `models/galaxy/${k}*`]);
  return out;
}

// The manifest's models matching a lookup, the sequel era's never (the
// manifest's names, lower case) → up to `max` names, shortest first
export function matches(names, find, max = 8) {
  return [...names]
    .filter((n) => find.test(n.toLowerCase()) && !/collision|destruction|_decal|fx\//.test(n))
    .sort((a, b) => a.length - b.length || a.localeCompare(b))
    .slice(0, max);
}

// The maps a model's parts name whose names say they hold a mask or the
// markings' paint (a combine, a mask, a decal, a pattern) → [name]
export function maskMaps(entries) {
  const out = new Set();
  for (const e of entries) for (const t of e.textures ?? []) if (/combine|mask|decal|pattern|marking|paint|_rgba/i.test(t)) out.add(t);
  return [...out].sort();
}

export const spec = {
  job: 'refit',
  title: 'Ships rebuilt from the bucket at their best cut, every layer kept',
  vram: 0,
  columns: ['name', 'route', 'fixes', 'url'],
  needs: () => [{ name: "the bucket's keys", keys: true, fix: "R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY (or ACCESS_KEY and SECRET_ACCESS_KEY) in the runner's .env (~\\actions-runner\\.env), then restart the runner" }],
  async plan() {
    return {
      items: ITEMS.map((i) => ({ ...i, find: i.find ? String(i.find) : undefined })),
      notes: [
        'layers: the Venator and the MC80 made again at max with every vertex colour and UV set kept (a max cut that loses one is refused), then their High, Mid, Low and far cuts with the hull colour, then published',
        'max: the Arquitens and the Lucrehulk at the bucket’s best, published; their MAX rows in galaxy/models.js are the next session’s',
        'lookup: the bucket’s manifest searched for each other short ship; nothing served changes',
        "the Venator's parts' maps that say mask, combine or decal are listed, so its markings come from the game's mask, never paint",
      ],
    };
  },
  async run(items, { root, env, log }) {
    const node = (args) => step(process.execPath, args, { cwd: root, env, log });
    node(['scripts/bf2017-fetch.mjs', 'manifest']);
    const { readManifest } = await import('../lib/bf2017-manifest.mjs');
    const manifest = readManifest(readFileSync(join(root, 'lab/assets/bf2017/web/models.jsonl'), 'utf8'));
    const rows = [];
    const files = new Set();
    for (const raw of items) {
      const item = ITEMS.find((i) => i.name === raw.name) ?? raw;
      if (item.route === 'lookup') {
        const found = matches(manifest.keys(), item.find);
        rows.push({ name: item.name, route: item.route, result: found.length ? found.join('<br>') : 'no game model of it in the bucket' });
        continue;
      }
      rmSync(join(root, 'lab/bf2017-fleet', `${item.name}.max.glb`), { force: true });
      try {
        for (const s of stepsFor(item)) node(s);
        for (const f of [maxFile(item.name), `public/models/galaxy/${item.name}.glb`, `public/models/galaxy/${item.name}.ultra.glb`, `public/models/galaxy/lod/${item.name}.glb`]) if (existsSync(join(root, f))) files.add(f);
        rows.push({ name: item.name, route: item.route, result: 'made, checked and published' });
      } catch (e) {
        rows.push({ name: item.name, route: item.route, result: `**failed**: ${String(e.message).split('\n')[0]}` });
      }
    }
    const venator = [...manifest.values()].filter((e) => /venatorclass_stardestroyer\//.test(e.name));
    const masks = maskMaps(venator);
    node(['scripts/ship-audit.mjs']);
    for (const f of ['src/data/galaxyAssets.json', 'src/data/modelCredits.json', 'docs/superpowers/evidence/ship-pbr/audit.tsv']) files.add(f);
    const report = [
      '| ship | route | result |',
      '| --- | --- | --- |',
      ...rows.map((r) => `| ${r.name} | ${r.route} | ${r.result} |`),
      '',
      `The Venator's parts name ${masks.length} map(s) that may hold its markings' mask:`,
      '',
      ...masks.map((m) => `- \`${m}\``),
      '',
      "Each capital's log line `layers:` says how many primitives carried vertex colours and UVs as read and as written.",
    ].join('\n');
    return { files: [...files], report, failed: rows.some((r) => r.result.startsWith('**failed')) };
  },
};

if (process.argv[1] === fileURLToPath(import.meta.url)) await runCli(spec);
