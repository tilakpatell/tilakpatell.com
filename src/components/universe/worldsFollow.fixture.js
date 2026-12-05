// What the tests use to ask of the map's own tables: is anything left
// pointing at where a world was? Every place a module exports (an [x, y, z],
// or an { x, y, z }) near a world's laid place is found, the world is stepped
// on round its star, and each is sorted: gone with the world keeping its
// offset, gone round with it (as far from the world and from its star as it
// was), or still where it was. What stands still must be meant to (a laid
// place, a neighbourhood's middle, a beacon): the tests name those.
// Pure (no React, DOM or three.js). A fixture: only the tests import it
// (worldsFollow.test.js, worldsFollow.scenario.test.js).
//
// placesIn(root, name) → [{ path, holder, value, read() → [x, y, z] }]: every place under an exported value
//   (holder: the object the place is a field of, for a rule that asks what row it is; value: the array or
//   the { x, y, z } itself, for a rule that asks whether it is one particular array)
// followed(mods, ids, { near, t, at }) → [{ id, path, holder, value, how: 'rides' | 'turns' | 'still' }]: what
//   lay within `near` of each world's laid place, and what it did when the worlds were stepped to t by `at`
//   (mods: { name: module }); the worlds are put back where they were laid before it returns
// modName('./chart/marks.js') → 'chart/marks': a module's name as the lists below spell it
//
// The stations go round the home sun, which is the map's origin: every three numbers a module
// exports that are small (a colour, a turret's offset on its hull, an axis) lie “near a station”.
// So what is found is sorted by what it is, never by where it lies:
// LOCAL: [{ what, why, at: [RegExp] }]: three numbers that are no place on the map, by the table they
//   are in. Each kind says why it cannot be left behind.
// STILL: [{ what, why, at: RegExp, when?(holder, value) → boolean }]: a place on the map that is meant
//   to stand still while the worlds go round, by its table and, where a table holds both kinds, by
//   which row it is. A station's own row, a park, a ramp or a label is in neither list.
// excuse(row) → the LOCAL or STILL entry that covers a row, or null
// leftBehind(rows) → ['id: path'], sorted: the rows that stayed still and nothing excuses
// stale(rows) → [what]: the entries of both lists that covered no row (a list is kept as short as it is true)

import { LAID, SUN } from './layout';
import { ringAt, systemOf } from './systems';
import { setWorldsTime, worldsLaid } from './worldsNow';

const num = (n) => typeof n === 'number' && Number.isFinite(n);

export function placesIn(root, name) {
  const out = [];
  const seen = new Set();
  const walk = (v, path, depth, holder = null) => {
    if (v === null || typeof v !== 'object' || depth > 7 || seen.has(v) || ArrayBuffer.isView(v)) return;
    seen.add(v);
    if (Array.isArray(v) && v.length === 3 && v.every(num)) {
      out.push({ path, holder, value: v, read: () => [v[0], v[1], v[2]] });
      return;
    }
    if (!Array.isArray(v) && num(v.x) && num(v.y) && num(v.z)) out.push({ path, holder, value: v, read: () => [v.x, v.y, v.z] });
    if (v instanceof Map) {
      let i = 0;
      for (const [k, x] of v) walk(x, `${path}<${typeof k === 'string' ? k : i++}>`, depth + 1, v);
      return;
    }
    if (v instanceof Set) {
      let i = 0;
      for (const x of v) walk(x, `${path}{${i++}}`, depth + 1, v);
      return;
    }
    let keys;
    try {
      keys = Object.keys(v);
    } catch {
      return;
    }
    if (keys.length > 4000) return;
    for (const k of keys) {
      let x;
      try {
        x = v[k];
      } catch {
        continue;
      }
      walk(x, `${path}.${k}`, depth + 1, v);
    }
  };
  walk(root, name, 0);
  return out;
}

const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export function followed(mods, ids, { near = 3000, t = 1_800_030_000, at = ringAt } = {}) {
  const found = [];
  for (const [name, mod] of Object.entries(mods)) {
    for (const p of placesIn(mod, name)) {
      const was = p.read();
      for (const id of ids) if (far(was, LAID[id]) < near) found.push({ ...p, id, was });
    }
  }
  setWorldsTime(t, { at, ids });
  const out = found.map(({ id, path, holder, value, read, was }) => {
    const now = read();
    const world = at(id, t);
    const off = [was[0] - LAID[id][0], was[1] - LAID[id][1], was[2] - LAID[id][2]];
    const rides = far(now, [world[0] + off[0], world[1] + off[1], world[2] + off[2]]) < 1e-6;
    const c = systemOf(id).ring.centre;
    const out2 = (p) => Math.hypot(p[0] - c[0], p[2] - c[2]);
    const turns = !rides && far(now, was) > 1e-6 && Math.abs(far(now, world) - far(was, LAID[id])) < 1e-6 && Math.abs(out2(now) - out2(was)) < 1e-6;
    return { id, path, holder, value, how: rides ? 'rides' : turns ? 'turns' : 'still' };
  });
  worldsLaid();
  return out;
}

export const modName = (path) => path.replace(/^\.\//, '').replace(/\.js$/, '');

export const LOCAL = [
  {
    what: 'an offset on a hull',
    why: 'A turret, a subsystem, an engine, a mount, a socket or a body’s part, in its ship’s or its creature’s own frame: it is drawn where its hull is, and no hull is a world.',
    at: [
      /^wars\.(TURRETS|SUBSYSTEMS)\./,
      /^capitalRules\.PARTS\./,
      /^engines\.(ENGINES|HERO_ENGINES|MOUNTED_ENGINES)\./,
      /^moduleMounts\.MOUNTS\./,
      /^shipModels(Core|Nodes)?\.ENGINES\./,
      /^hulls\.(FALCON|XWING)_ENGINES\./,
      /^shipyard\/parts\.MODULES\.\d+\.sockets\./,
      /^leviathans\.PURRGIL\./,
      /^gunplay\.GRIP_FIX\./,
      /^moduleShapes\.LAY$/,
    ],
  },
  {
    what: 'a slot in a formation',
    why: 'Where a ship flies in its wing, its fleet or its picket, from the formation’s own middle and along its own heading: the formation is placed each time it is flown.',
    at: [/^sectorFleet\.FEDERATION\.ships\.\d+\.off$/, /^gateFleetPlan\.STATIONS\.\d+\.at$/, /^wingRules\.WING\.slot$/],
  },
  {
    what: 'an offset in a neighbourhood',
    why: 'A member’s or a landmark’s place from its neighbourhood’s own middle (memberAt adds the middle): the place itself is layout.js’s, and that is followed.',
    at: [/^neighbourhoods\.NEIGHBOURHOODS\.\d+\.(members|landmarks)\./],
  },
  {
    what: 'a colour',
    why: 'Red, green and blue, not x, y and z.',
    at: [
      /^wars\.WARS\.\w+\.sides\.\d+\.(laser|turbo)$/,
      /^(hunterRules|hunters)\.FACTIONS\.\w+\.laser$/,
      /^sides\.SIDES\.\w+\.(allies|factions)\.\w+\.(colour|laser)$/,
      /^npcs\/index\.NPCS\.\w+\.bolt$/,
      /^(palette|shared\/space)\.PALETTE\.\w+\.linear$/,
      /^wingRules\.WING_KINDS\.\w+\.colour$/,
      /^fleetRickmortyKit\.FED_(BLUE|JET)$/,
      /^events\/playFights\.WRECK\.bolt$/,
      /^landings\/landings\.LANDINGS\.\w+\.(biomes\.\d+\.)?leaves\.crown\.(lit|shade)$/,
      /^landings\/canopy\.CANOPY\.look\.(lit|shade)$/,
      /^sky\/place\.HOME_GALAXY\.(old|young)$/,
    ],
  },
  {
    what: 'a direction',
    why: 'An axis, a bearing or the way a light falls: a unit vector from nowhere in particular.',
    at: [/^battleKit\.(UP|ZERO)$/, /^orient\.(NOSE|RIGHT|UP)$/, /^maw\.(DISK_N|TILT)$/, /^planetShading\.LIGHT$/, /^post\.(FILL|LIGHT)$/, /^sky\/place\.(HOME_BEARING|HOME_GALAXY\.axis)$/, /^gateFleetPlan\.LANES\.\d+\.dir$/],
  },
  {
    what: 'a sector’s address',
    why: 'Which cube of the grid, [sx, sy, sz] in whole sectors: the Core’s is [0, 0, 0].',
    at: [/^market\/trade\.HOME\.sector$/, /^wanted\.CORE\.cube$/, /^poses\.(ENDLESS_POSES|LIGHT_POSES)\.[\w-]+\.(sector|rogue)$/],
  },
  {
    what: 'three numbers of another kind',
    why: 'A battle’s three stages, three sizes of a hunt, a biome’s place on its own ground in metres: a list that happens to be three long.',
    at: [/^battlePlan\.PLAN\.(gates|stageHp)$/, /^online\/expansions\/hunt\/rules\.SIZES$/, /^landings\/landings\.LANDINGS\.\w+\.biomes\.\d+\.near$/],
  },
];

const isSun = (holder, value) => value === SUN.at || holder?.id === 'sun' || holder?.id === 'chart:sun';
export const STILL = [
  { what: 'where a world was laid', why: 'LAID is the point a world’s ring goes through, kept apart and frozen so the ring, the keep-outs and a fixture can read it.', at: /^layout\.LAID\./ },
  {
    what: 'the home sun',
    why: 'What the stations go round: its own place, its solid, its light, its star’s row, its mark on the chart and what a waypoint keeps clear of it.',
    at: /^(layout\.SUN\.at|ship\.SOLIDS\.\d+\.at|deep\.STARS\.\d+\.at|lighting\.STARS\.\d+\.at|waypoints\.KEEP_OUT\.\d+\.at|chart\/marks\.HAND_MARKS\.\d+\.at)$/,
    when: isSun,
  },
  { what: 'the main sector’s middle', why: 'The map’s origin, which the home sun is laid on: a sector’s frame, no world’s.', at: /^(layout|shared\/space)\.SECTORS\.main\.origin$/ },
  { what: 'the chart’s views', why: 'Where the chart is centred for the whole map and for the home system: the system’s middle, not a station.', at: /^nav\.CHART_VIEWS\.(all|home)\.origin$/ },
  {
    what: 'the home system’s beacons',
    why: 'Four round its edge, 332 out, past the belt and clear of the stations’ ring (worldRings.test.js): their ids are shared between pilots and name a fixed spot. The home region’s hub is the first of them.',
    at: /^(waypoints\.HOME_BEACONS\.\d+\.at|regions\.REGIONS\.\d+\.hub)$/,
    when: (holder) => holder?.region === 'home' || holder?.id === 'home',
  },
  {
    what: 'a part of space on the chart',
    why: 'The Core’s and the home system’s middles and the regions’ centres, which the chart names and rings: the middle of six stations going round as one is the sun, and does not move.',
    at: /^(chart\/groups\.GROUPS\.\d+\.at|chart\/marks\.REGIONS\.\d+\.centre|chart\/marks\.HAND_MARKS\.\d+\.at)$/,
    // (the chart's marks hold the stations' and the worlds' own too: of those, only a part of space's name)
    when: (holder) => !('pickable' in (holder ?? {})) || holder.kind === 'region',
  },
  { what: 'the phone', why: 'The giant phone past the belt, 470 out and 60 up: a thing of the home system that is no station and goes round nothing.', at: /^phone\.PHONE\.at$/ },
  { what: 'a pose', why: 'Where a check holds the ship for a picture of the whole home system, at its near edge: a camera’s place, held with the worlds where they were laid.', at: /^poses\.POSES\.overview\.at$/ },
];

export function excuse(row) {
  for (const k of LOCAL) if (k.at.some((re) => re.test(row.path))) return k;
  for (const k of STILL) if (k.at.test(row.path) && (!k.when || k.when(row.holder, row.value))) return k;
  return null;
}

export const leftBehind = (rows) => [...new Set(rows.filter((r) => r.how === 'still' && !excuse(r)).map((r) => `${r.id}: ${r.path}`))].sort();

export function stale(rows) {
  const used = new Set(rows.filter((r) => r.how === 'still').map(excuse));
  return [...LOCAL, ...STILL].filter((k) => !used.has(k)).map((k) => k.what);
}
