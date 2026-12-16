// The dressing of the named worlds that are new to the site (src/lib/land/flight/named/<id>.js, a row with its own
// `site`): the few things that stand on each, either made with Meshy (meshy.ai, the site owner's account) from words,
// an original design of the world's own, or a real scan from Sketchfab, credited to who made it. Each is cut to the
// site's detail levels by scripts/gen3d/web.mjs into public/models/gen3d/atlas-<name>[.hq|.lo|.ultra].glb and
// credited in public/games/credits.json. The output is committed: the site never calls Meshy or Sketchfab.
//
// Every Meshy request body is made by scripts/lib/meshy-spec.mjs (meshy-7.5, the mesh as generated at 4K geometry,
// PBR maps at 4K), and its task id is kept in scripts/atlas-dressing-tasks.json, so a step run again never pays twice.
// A Sketchfab entry names its uid, author, licence and page; only a model its author offers for download is taken.
//
//   node scripts/atlas-dressing.mjs <step> [name …]
//   steps: balance (free), ask (Meshy: 35 credits a model; Sketchfab: nothing), fetch (free: download, cut, credit)
//   NODE_USE_ENV_PROXY=1 NODE_USE_SYSTEM_CA=1 where a proxy holds the keys (no key here, no Authorization sent);
//   else MESHY_API_KEY and SKETCHFAB_TOKEN from the environment, never printed
//
//   DRESSING → { name: { world, what, prompt, texture } | { world, what, uid, by, licence, page } }
//   bodyOf(name) → the Meshy body for a made entry; creditOf(name, taskId) → its line in credits.json

import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { credits, modelBody } from './lib/meshy-spec.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TASKS = join(ROOT, 'scripts', 'atlas-dressing-tasks.json');
const RAW = join(ROOT, 'node_modules', '.cache', 'atlas-dressing');
const MESHY = 'https://api.meshy.ai/openapi';
const SKETCHFAB = 'https://api.sketchfab.com/v3';

const LOOK = 'Photorealistic, physically based materials, weathered and believable, sharp detail, no text, no logos.';
const made = (world, what, prompt, texture, more = {}) => ({ world, what, prompt: `${prompt} ${LOOK}`, texture, ...more });
const scan = (world, what, uid, by, licence, page, more = {}) => ({ world, what, uid, by, licence, page, ...more });

export const DRESSING = {
  // Kelvane, the ice world
  'kelvane-station': made('kelvane', 'a polar survey station on stilts', 'A small polar survey station standing alone: three low rounded insulated cabins of off-white composite panels joined by short covered walkways, the whole raised on braced steel stilt legs with a metal stair down to the ground, a round observatory dome with a closed slit on the largest cabin, a lattice radio mast with guy wires, a row of fuel drums and a sledge beside one leg, orange safety stripes round the hatches, wind-packed snow and frost on its windward side.', 'Off-white painted composite panels gone grey with frost, bare galvanised steel legs with rust at the bolts, orange hazard stripes, dark glass portholes, packed snow on the upwind faces.'),
  'kelvane-icecut': made('kelvane', 'an ice-cutters’ quarry works', 'An ice quarry works on a glacier: a stepped terrace of sawn blue glacier ice with clean vertical cut faces and saw lines, neat stacks of big rectangular cut ice blocks bound with straps, a tall weathered A-frame cable crane of steel lattice and timber with a hanging block and tackle lifting one ice block, a long wooden sledge loaded with blocks, a small tin-roofed winch hut with a stove pipe, coiled rope, ice saws and orange marker poles, snow drifted in the corners.', 'Translucent blue-white glacier ice with white frosted edges and saw marks, grey weathered timber, rusted dark steel lattice, faded orange marker paint, a dull tin roof with snow on it.'),
  // (the Cutting Works as a camp that is lived in: each piece a cluster of many things, one theme, one set of materials)
  'kelvane-cabins': made('kelvane', 'a row of four ice-cutters’ cabins', 'A row of four small ice-cutters’ cabins standing side by side on a glacier: each a squat cabin of grey weathered timber planks on short stilts with a steep tin roof heavy with snow, a stove pipe with a cowl, a small porch with a storm lantern glowing amber, one small four-pane window glowing warm amber from inside, doors painted faded orange each with a different painted number plate, skis and ice saws leaning on the walls, a drying rack with furs, firewood stacks under the eaves, a plank boardwalk linking the four porches, icicles along the eaves, snow drifted against the windward walls.', 'Silver-grey weathered timber, dull galvanised tin roofs with snow and rust at the nails, faded orange doors, warm amber glowing lantern and window glass, white snow and clear icicles, dark stove pipes.', { glow: true }),
  'kelvane-blockyard': made('kelvane', 'an ice block yard with a saw rig and roller ramp', 'An ice block stacking yard on a glacier: three long neat rows of large rectangular blue-white ice blocks stacked three high on timber pallets and bound with steel straps, each stack with a painted tally board, a long inclined roller conveyor ramp of steel rollers on a timber trestle with blocks riding on it, a steam-driven ice saw rig with a huge toothed circular blade, a boiler and a flywheel, tarpaulins roped over two stacks, hand hooks and tongs on a rack, two lantern poles with amber lamps, trampled snow and ice chips on the ground.', 'Translucent blue-white sawn ice with frosted edges, grey timber pallets and trestles, dark oiled and rusted steel machinery, a brass-banded black boiler, faded orange tarpaulins, amber lamp glass.', { glow: true }),
  'kelvane-haul': made('kelvane', 'a tracked crawler hauling three sledges of ice blocks', 'A polar haul train on snow: a boxy tracked crawler tractor with wide rubber-and-steel tracks, a small glazed cab with a roof rack and two round headlamps, a tall exhaust stack, painted faded orange with a white number and patches of rust and packed snow, towing three long timber cargo sledges on steel runners coupled by chains, each sledge loaded with strapped blue-white ice blocks under rope netting, a spare runner and fuel cans lashed on the last sledge.', 'Faded orange chipped paint over rusted steel, black rubber track pads with packed snow, grey timber sledge beds, blue-white ice blocks with frosted edges, dull steel chains, amber headlamp glass.', { glow: true }),
  'kelvane-stores': made('kelvane', 'a fuel and stores yard with a workshop shed', 'A polar camp stores yard: a corrugated tin workshop shed with its wide door open showing a workbench, tools and a hanging lamp inside, two horizontal fuel tanks on steel cradles with hoses and a hand pump, rows of oil drums painted orange and grey, stacked wooden crates under roped tarpaulins, a diesel generator on a skid with an exhaust pipe and cables, a rack of spare saw blades, a tall lattice lamp mast with two amber floodlamps, snow shovels, everything half drifted with snow on its windward side.', 'Dull grey corrugated tin with rust streaks, faded orange and grey painted drums with dents, weathered pale timber crates, olive tarpaulins, dark steel tanks with frost, amber lamp glass, white snow.', { glow: true }),
  'kelvane-windwall': made('kelvane', 'a windbreak wall of stacked ice blocks with a gate', 'A long windbreak wall built of big sawn ice blocks laid like masonry in six courses, gently curved, about four metres high, the blocks blue-white and translucent with packed snow in the joints, a timber-framed gateway through the middle with a heavy plank gate standing half open, a storm lantern on an iron bracket each side of the gate glowing amber, a row of orange marker poles with pennants along the wall top, a snow drift banked high against the windward side and wind-scoured hollows on the lee side.', 'Translucent blue-white ice blocks with white frosted faces and packed snow joints, grey weathered timber gate frame with iron straps, faded orange poles and pennants, amber lantern glass.', { glow: true }),
  'kelvane-lampmast': made('kelvane', 'a lamp mast with a marker flag', 'A single tall polar camp lamp mast: a slim tapering lattice pole of galvanised steel about eight metres high on a square timber sled base weighted with two ice blocks, guyed with three thin wires to ice screws, a crossarm at the top carrying two caged lamps glowing warm amber, a small faded orange wind pennant, a cable looping down to a junction box, rime ice built up on the windward side of the lattice.', 'Dull galvanised steel lattice with white rime ice, grey timber base, blue-white ice blocks, amber glowing lamp glass in black wire cages, faded orange pennant.', { glow: true, top: { faces: 36000, tex: 2048 } }),
  'kelvane-watertower': made('kelvane', 'a meltwater tank tower', 'A meltwater tank tower in a polar camp: a round insulated tank clad in riveted grey tin panels standing on four braced steel legs, a conical snow-covered lid with a vent, a ladder with a safety cage up one side, a lagged pipe wrapped in canvas running down to a heated pump hut the size of a cupboard with a small glowing amber window and a stove pipe, long icicles hanging from the tank rim and the pipe joints, a frozen overflow of blue ice spilling down one leg to the ground.', 'Dull grey riveted tin with rust at the seams, dark braced steel legs with frost, canvas pipe lagging, clear icicles and blue frozen overflow ice, amber window glow, white snow on the lid.', { glow: true }),
  'kelvane-ice-forms': scan('kelvane', 'ice formations, scanned at Ice Castles, New York', '293eff95dafc409f8d203374e0ff45be', 'Katie Alois (kalois)', 'CC BY 4.0', 'https://sketchfab.com/3d-models/ice-castles-ny-ice-formations-293eff95dafc409f8d203374e0ff45be'),
  // Thalmere, the ocean world: a tide-harvest people's harbour, verdigris copper scales over pale coral stone
  'thalmere-sailhall': made('thalmere', 'a harbour hall under an upturned hull, with two rotor-sail towers', 'A seafaring people’s harbour hall standing on a low quay of pale coral stone blocks: a long hall whose roof is a great upturned boat hull clad in overlapping verdigris green copper scales, its keel the ridge, round porthole windows along the stone walls, a carved timber double door at one gable end, two tall slim cylindrical rotor-sail towers of white painted steel with a faded teal spiral stripe rising beside it, fishing nets drying on timber racks, stacked wicker crab pots, coiled rope on iron bollards, lanterns of sea-green glass on poles, barnacles and dark weed along the foot of the quay.', 'Verdigris green weathered copper scales with brown streaks, pale cream coral limestone blocks with salt stains, bleached grey timber, white painted steel with rust runs and a faded teal stripe, sea-green glass.'),
  'thalmere-beacon': made('thalmere', 'a tide beacon of stacked coral-stone drums under a copper cap', 'A tall tide beacon tower: a tapering tower of seven stacked drums of pale coral stone, each drum a little narrower than the one below, a ring gallery with an iron rail near the top, a glass lantern room holding a large faceted lens, a domed cap of overlapping verdigris green copper scales with a wind vane shaped like a fish, an open stone stair winding round the outside of the tower, a small arched door at the foot, a base stained dark with weed and barnacles, rusted mooring rings.', 'Pale cream coral limestone with salt and rust stains, verdigris green copper scales, dark iron rail and rings, clear glass with a sea-green tint.'),
  'thalmere-stacks': scan('thalmere', 'sea stacks, scanned in Altanwinny Bay, Donegal', '2ed0cf52a4f543b4b4f628da8e676650', 'Carraig Nua Geoscience (Gweedore)', 'CC BY 4.0', 'https://sketchfab.com/3d-models/sea-stacks-in-altanwinny-bay-2ed0cf52a4f543b4b4f628da8e676650'),
  // Tessarim, the desert world: the valley of a vanished people who measured the sky, red sandstone and old bronze
  'tessarim-gnomon': made('tessarim', 'a colossal stone sundial, its gnomon a leaning blade of sandstone', 'An ancient colossal stone sundial standing alone in a desert: a huge triangular gnomon blade built of red sandstone blocks leaning at a steep angle, as tall as a tower, rising from the middle of a broad round dial floor of fitted stone slabs carved with radiating hour lines and rings of worn glyphs, twelve squat marker stones round the rim of the dial, one cracked and toppled, sand drifted into the carved lines and against the foot of the blade, wind-eroded rounded edges and fallen chips, no plants.', 'Iron-red and ochre sandstone with darker desert varnish streaks, pale sand in the cracks and carved lines, wind-polished worn edges.'),
  'tessarim-ring': made('tessarim', 'a ruined stepped observatory with its bronze ring fallen', 'The ruin of an ancient stepped observatory in a desert: a square stepped platform of four tiers of large red sandstone blocks with a broad stair up one side, on its top a pair of tall stone cradle piers that once held an instrument, and a giant bronze armillary ring, green-brown with age and engraved with degree marks, fallen from its cradle and lying tilted against the steps, a second broken arc of the ring half buried in sand at the foot, collapsed blocks, drifted sand on every step, no plants.', 'Iron-red sandstone blocks with dark varnish and pale sand in the joints, old bronze gone brown with green verdigris in the engraved marks, dull not shiny.'),
  'tessarim-anvil': scan('tessarim', 'a desert rock formation, scanned in the Judean Desert', 'faada592a83a4a05825e9140bb295688', 'Doron Altaratz (doron_altaratz)', 'CC BY-NC-SA 4.0 (its description’s word; its licence field says CC BY, and the stricter is kept: non-commercial, and this cut carries the same licence)', 'https://sketchfab.com/3d-models/desert-rock-formation-judean-desert-israel-faada592a83a4a05825e9140bb295688'),
  // Irrowen, the jungle world: a gorge people who catch the rain, mossy stone, woven thatch and green-brown copper
  'irrowen-raincatcher': made('irrowen', 'a rain-catcher tower: a mossy stone cistern under a great copper funnel', 'A rain-catcher tower of a jungle people: a tall round cistern tower of dark mossy stone blocks, crowned by a huge shallow funnel dish of hammered copper gone green-brown, wider than the tower, held on carved timber brackets, with three open stone chutes spiralling down the outside of the tower and spilling into round stone basins at its foot, a narrow stair with a rope rail, hanging vines and ferns growing from the joints, clay water jars and a wooden bucket hoist at the base, wet and weathered.', 'Dark grey-green wet stone with thick moss, green-brown patinated hammered copper with rain streaks, dark wet timber, terracotta jars, bright green ferns and vines.'),
  'irrowen-market': made('irrowen', 'a market hall on stilts under steep woven roofs', 'A jungle market hall on stilts: a long open-sided timber hall raised on thick dark hardwood posts over a mossy stone platform, three steep overlapping roofs of woven palm thatch with deep eaves and carved ridge horns, rolled bamboo blinds, stalls with baskets of fruit and sacks, hanging paper and glass lanterns, a plank stair and a rope-and-plank footbridge leading off one end, potted ferns, moss on the lower posts, rain-dark and weathered.', 'Dark wet hardwood, grey-gold weathered palm thatch with green moss at the edges, mossy stone, faded red and saffron cloth, warm amber lanterns.'),
  // Brannoch, the volcanic world: black sand and green slopes, farmsteads built of basalt columns round steam vents
  'brannoch-steading': made('brannoch', 'a turf-roofed steading of basalt columns round a steam vent', 'A remote farmstead on a volcanic plain: a low long house whose walls are stacked hexagonal black basalt columns, with a thick turf roof of green grass that curves down to the ground at both ends, a stout door of grey driftwood, two small deep-set windows, beside it a copper-capped stone chimney stack piped to a steaming ground vent with riveted copper pipes running into the house wall, a drystone sheep fold of black rock, peat stacks, a hand cart, black sand and moss at its foot.', 'Matte black and dark grey hexagonal basalt, vivid green moss and turf, grey bleached driftwood, copper pipes with green-brown patina and steam stains, black volcanic sand.'),
  'brannoch-glasshouse': made('brannoch', 'three glasshouses heated by a fumarole', 'A cluster of three small glasshouses on a volcanic plain: each a low barrel vault of many small glass panes in a dark iron frame standing on a knee-high wall of black basalt blocks, green crops visible inside, joined by riveted copper steam pipes to a squat stone-and-copper heat tower built over a steaming ground vent, valve wheels, a rain barrel, wooden crates of vegetables, moss on the stones, black sand round the foot, condensation on the glass.', 'Black basalt blocks, dark iron glazing bars with rust, slightly green glass with condensation, patinated copper pipes, bright green leaves inside, black volcanic sand and moss.'),
};

// (`glow`: a thing with lamps of its own keeps its emission map, which 8K maps would drop: meshy-spec.mjs)
export const bodyOf = (name) => modelBody({ prompt: DRESSING[name].prompt, texture_prompt: DRESSING[name].texture, glow: Boolean(DRESSING[name].glow) });

export function creditOf(name, id) {
  const d = DRESSING[name];
  if (d.uid) return { source: d.page, id: d.uid, name: `${d.what} (Sketchfab); cut for the site by scripts/gen3d`, authors: [d.by], license: d.licence, derived: 'Cut to the site’s detail levels by scripts/gen3d/web.mjs (simplified, textures to WebP): a changed copy' };
  return { source: 'https://www.meshy.ai', id, name: `${d.what}, generated for this site with Meshy AI (text to 3D, meshy-7.5, 4k geometry, 4k PBR maps); cut for the site by scripts/gen3d`, authors: ['Tilak Patel, with Meshy AI'], license: 'Meshy paid-plan output, owned by the site owner', derived: 'Cut to the site’s four detail levels by scripts/gen3d/web.mjs' };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const auth = (key) => (key ? { Authorization: key } : {});
async function call(url, { method = 'GET', key, data } = {}) {
  const r = await fetch(url, { method, headers: { ...auth(key), ...(data ? { 'Content-Type': 'application/json' } : {}) }, body: data ? JSON.stringify(data) : undefined });
  const text = await r.text();
  if (!r.ok) throw new Error(`${method} ${url.replace(/\?.*/, '')}: ${r.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : {};
}
const meshyKey = () => (process.env.MESHY_API_KEY ? `Bearer ${process.env.MESHY_API_KEY}` : null);
const sketchfabKey = () => (process.env.SKETCHFAB_TOKEN ? `Token ${process.env.SKETCHFAB_TOKEN}` : null);
const load = async () => (existsSync(TASKS) ? JSON.parse(await readFile(TASKS, 'utf8')) : {});
const save = (s) => writeFile(TASKS, `${JSON.stringify(s, null, 2)}\n`);
async function download(url, file) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`download ${r.status}`);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, Buffer.from(await r.arrayBuffer()));
}
async function waitFor(id, label) {
  for (let i = 0; ; i++) {
    const t = await call(`${MESHY}/v2/text-to-3d/${id}`, { key: meshyKey() });
    if (t.status === 'SUCCEEDED') return t;
    if (['FAILED', 'CANCELED', 'EXPIRED'].includes(t.status)) throw new Error(`${label}: ${t.status} ${t.task_error?.message ?? ''}`);
    if (i % 6 === 0) console.log(`  ${label}: ${t.status} ${t.progress ?? 0}%`);
    await sleep(10000);
  }
}

// A model as the flight stands it (flight/module.js's placeLandmark: its foot on y = 0, its middle over the place):
// a generated model and a scan both come centred on their own middle, or wherever their author left them
async function stood(raw) {
  const { getBounds } = await import('@gltf-transform/functions');
  const { io } = await import('./gen3d/web.mjs');
  const nio = await io();
  const doc = await nio.read(raw);
  const scene = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0];
  const { min, max } = getBounds(scene);
  const foot = doc.createNode('stood').setTranslation([-(min[0] + max[0]) / 2, -min[1], -(min[2] + max[2]) / 2]);
  for (const child of scene.listChildren()) foot.addChild(child);
  scene.addChild(foot);
  const file = raw.replace(/\.glb$/, '.stood.glb');
  await nio.write(file, doc);
  return { file, size: max.map((v, i) => +(v - min[i]).toFixed(3)) };
}

const STEPS = {
  async balance() {
    console.log(`balance ${(await call(`${MESHY}/v1/balance`, { key: meshyKey() })).balance}`);
  },
  async ask(names, s) {
    const todo = names.filter((n) => DRESSING[n].prompt && !s[n]?.task);
    const { balance } = await call(`${MESHY}/v1/balance`, { key: meshyKey() });
    const cost = todo.length * credits();
    console.log(`ask: ${todo.length} to make (${cost} credits), balance ${balance}`);
    if (cost > balance) throw new Error('not enough credits');
    for (const n of todo) {
      const { result } = await call(`${MESHY}/v2/text-to-3d`, { method: 'POST', key: meshyKey(), data: bodyOf(n) });
      s[n] = { task: result, asked: new Date().toISOString().slice(0, 10), credits: credits() };
      await save(s);
      console.log(`${n} asked: ${result}`);
    }
  },
  async fetch(names, s) {
    const { publish } = await import('./gen3d/web.mjs');
    for (const n of names) {
      const d = DRESSING[n];
      const raw = join(RAW, `${n}.glb`);
      if (!existsSync(raw)) {
        if (d.uid) {
          const got = await call(`${SKETCHFAB}/models/${d.uid}/download`, { key: sketchfabKey() });
          if (!got.glb?.url) throw new Error(`${n}: its author offers no GLB download`);
          await download(got.glb.url, raw);
        } else {
          if (!s[n]?.task) throw new Error(`${n}: ask for it first`);
          const t = await waitFor(s[n].task, n);
          if (t.thumbnail_url) await download(t.thumbnail_url, join(RAW, `${n}.png`));
          await download(t.model_urls.glb, raw);
        }
      }
      // (a made model keeps its four cuts at their full budgets, its maps at the 4K they were made at; a thin lattice
      // or a scan's thousands of charts reach the light cut's budget only across their seams)
      const { file, size } = await stood(raw);
      console.log(`${n}: ${size.join(' × ')} as it came (x, y, z)`);
      const out = await publish(file, `atlas-${n}`, { what: d.what, ultra: !d.uid, acrossSeams: true, credit: creditOf(n, s[n]?.task), top: d.top ?? (d.uid ? undefined : { faces: 300000, tex: 4096 }) });
      for (const [tier, c] of Object.entries(out.cuts)) console.log(`${n} ${tier}: ${Math.round(c.after)} triangles, ${(c.bytes / 1048576).toFixed(2)} MB`);
    }
  },
};

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [step, ...rest] = process.argv.slice(2);
  if (!STEPS[step]) throw new Error(`step: one of ${Object.keys(STEPS).join(', ')}`);
  const names = rest.length ? rest : Object.keys(DRESSING);
  for (const n of names) if (!DRESSING[n]) throw new Error(`no dressing ${n}`);
  await STEPS[step](names, await load());
}
