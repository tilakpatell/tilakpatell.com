// The Grand Staircase’s pictures (the owner’s “more pictures”): its walls
// hung floor to ceiling, crowded the way a school’s old staircase is, every
// bay between the pilasters on every floor a hang of portraits, landscapes,
// still lifes, hunts and feasts in gilt, oak, black and oval frames, clear of
// the windows, the great doors, the landings’ doors and torches and the
// platforms’ undersides. The named sitters (rules/portraits.js) keep their
// frames by the landings, painted sharp; the wanderer still walks between
// them; every sitter painted with a face to you (the named ones, the Fat
// Lady and a few of the Entrance Hall's portraits) turns their eyes after you
// as you pass along the wall, and back when you have gone. The Fat Lady hangs
// on her door, a bowl of fruit by the kitchens’.
//
//   stairPictures({ kit, renderer, tier, rt, pstate }) → { gallery, frameSpots, watchers, show(frameId, subjectId | null), look(camera, origin) }
//     watchers: the frames whose sitter's eyes follow you (low: Violet's alone, as it was)
//     frameSpots: the named frames (and the Fat Lady’s), as the room’s wanderer and lines read them
//     ladyLight: where the light on the Fat Lady comes from (the room lights it, mid and up)

import { SUBJECTS, FRAMES } from '../rules/portraits';
import { CATALOGUE, hang, subjectOf } from '../rules/paintings';
import { LANDINGS } from '../rules/staircases';
import { SHAFT, frameAt, landingAt } from './plan/staircase';
import { createGallery } from './paintings';
import { wallSpots } from './paintings/walls';
import { armour } from './dressing/armour';

const H = SHAFT.half;
const F = SHAFT.floor;
const OFF = 0.08; // m the pictures’ faces stand off the wall
const EYES = 'violet';
// (the sitters painted facing out, whose eyes the painter can turn: rules/paintings' poses with a face to you)
const FACING = new Set(['bust', 'half', 'standing', 'pair', 'lady']);
const watches = (id) => FACING.has(subjectOf(id)?.pose) && !subjectOf(id)?.back;
const turned = (id) => [`${id}@-1`, `${id}@1`];
const NAMED = [...SUBJECTS.map((s) => s.id), 'empty', ...turned(EYES)];
// The named frames' atlases. Low keeps its one, every sitter in it and Violet's eyes both ways. Mid and up paint
// every facing sitter both ways, which is more than one atlas's sixteen cells: a frame shows only its own sitter,
// the wanderer (the one who moves, rules/portraits.js) or nobody, so the frames go into atlases a few at a time,
// each atlas with the wanderer, the empty frame and its own frames' sitters (each with its two looks).
const WANDERER = 'cadogan';
const CELLS = 16;
function namedGroups(spots, tier) {
  if (tier === 'low') return spots.map((f) => ({ ...f, group: 'named', also: NAMED }));
  let k = 0;
  let used = 2;
  return spots.map((f) => {
    const own = f.subject && f.subject !== WANDERER && f.subject !== 'empty' ? [f.subject, ...(watches(f.subject) ? turned(f.subject) : [])] : [];
    if (used + own.length > CELLS) {
      k++;
      used = 2;
    }
    used += own.length;
    return { ...f, group: `named:${k}`, own };
  }).map((f, _, all) => ({ ...f, also: [WANDERER, 'empty', ...all.filter((g) => g.group === f.group).flatMap((g) => g.own)], own: undefined }));
}
// (how many of the Entrance Hall's own portraits watch too, mid and up: three cells each, in the Fat Lady's atlas,
// which has room for them, so they cost no draw)
const HALL_WATCHERS = 3;
// (you are watched within this many metres of a frame, and looked at from this far along the wall either side)
const NEAR = 16;
const SIDE = 1.2;
const KINDS = ['portrait', 'portrait', 'landscape', 'stilllife', 'hunt', 'feast'];

// the bays between the pilasters, along each wall as its u runs (rooms/stairShell.js puts them at ±8, ±4, 0)
const NS_BAYS = [[-11.6, -8.36], [-7.64, -4.36], [-3.64, -0.36], [0.36, 3.64], [4.36, 7.64], [8.36, 11.6]];
const WE_BAYS = [[-10.86, -0.36], [0.36, 10.86]];
// the windows high in the end walls, [x, foot] (stairShell.js’s), each 1.8 wide and 6.5 high in its moulding
const WIN_N = [[-6, 12], [-2, 21], [2, 12], [6, 21]];
const WIN_S = [[-6, 16], [-2, 25], [2, 16], [6, 25]];

const WALLS = [
  { key: 'n', at: [0, 0, -H + OFF], ry: 0, bays: NS_BAYS, avoid: () => WIN_N.map(([x, y]) => [x - 1.3, x + 1.3, y - 0.4, y + 7.2]) },
  // (u runs along each wall to the right as you face it: on the south wall that is toward −x)
  { key: 's', at: [0, 0, H - OFF], ry: Math.PI, bays: NS_BAYS, avoid: () => [...WIN_S.map(([x, y]) => [-x - 1.3, -x + 1.3, y - 0.4, y + 7.2]), [-2.7, 2.7, 0, 7.6]] },
  { key: 'w', at: [-H + OFF, 0, 0], ry: Math.PI / 2, bays: WE_BAYS, side: 'w', z: (u) => -u },
  { key: 'e', at: [H - OFF, 0, 0], ry: -Math.PI / 2, bays: WE_BAYS, side: 'e', z: (u) => u },
];

// on the side walls, the landings: their doors, torches and named frames, and the platform over each band’s top
function landingAvoid(wall, f) {
  const out = [];
  for (const l of LANDINGS) {
    if (l.side !== wall.side) continue;
    const p = landingAt(l.id);
    const u = wall.side === 'w' ? -p.at[2] : p.at[2];
    if (l.floor === f) out.push([u - 4.5, u + 4.5, f * F, f * F + 4.6]);
    // (the corbels under the next floor’s platform)
    if (l.floor === f + 1) out.push([u - 2.8, u + 2.8, (f + 1) * F - 2.2, (f + 1) * F]);
  }
  return out;
}

export function stairSpots({ tier = 'high' } = {}) {
  const spots = [];
  for (let f = 0; f < SHAFT.floors; f++)
    for (const wall of WALLS) {
      if (wall.key === 'e' && f === 0) continue; // (the Entrance Hall’s east wall is all doors)
      const avoid = [...(wall.avoid?.() ?? []), ...(wall.side ? landingAvoid(wall, f) : [])];
      // (the Entrance Hall’s north wall keeps its foot for the armour stood along it)
      const v0 = f === 0 ? (wall.key === 'n' ? 2.5 : 0.75) : f * F + 0.2;
      const v1 = f === SHAFT.floors - 1 ? f * F + 4.1 : (f + 1) * F - 0.78;
      wall.bays.forEach(([u0, u1], b) => {
        const s = wallSpots({ id: `s${wall.key}${f}${b}`, at: wall.at, ry: wall.ry, u0, u1, v0, v1, avoid, seed: 31 + f * 101 + b * 7 + wall.key.charCodeAt(0), min: 0.6, max: 2.1, gap: 0.26, kinds: KINDS });
        spots.push(...s);
      });
    }
  // (low hangs one in twenty-five of them, spread over the walls, so the frame costs no more than the room’s old one)
  return tier === 'low' ? spots.filter((_, i) => i % 25 === 0) : spots;
}

export function stairPictures({ kit, renderer = null, tier = 'high', rt = null, pstate }) {
  const low = tier === 'low';
  const frameSpots = namedGroups(FRAMES.map((id) => ({ id, ...frameAt(id), subject: pstate.at[id] ?? 'empty', fine: true, frame: 'gilt' })), tier);
  const lady = landingAt('7w');
  // (on low, which lights no lamp, the canvas glows a little of its own: she is the tower's door)
  frameSpots.push({ id: 'fatlady', at: [-H + OFF, lady.at[1] + 1.45, lady.at[2]], ry: Math.PI / 2, w: 1.5, h: 2.3, subject: 'fatlady', fine: true, group: 'lady', also: ['fatladyBack', ...(low ? [] : turned('fatlady'))], frame: 'gilt', glow: low ? 0.22 : 0 });
  // (where the light that falls on her comes from, mid and up: high and out from the wall, the cressets' height)
  const ladyLight = [-H + 1.7, lady.at[1] + 4.2, lady.at[2]];
  const fruit = { id: 'fruit', at: [H - OFF, 1.7, 3], ry: -Math.PI / 2, w: 1.0, h: 0.8, subject: 's0', fine: true, group: 'lady', frame: low ? 'gilt' : 'oak' };
  // (low’s pool is half the catalogue, so its one atlas holds them all)
  const pool = low ? CATALOGUE.filter((s) => KINDS.includes(s.kind) && !NAMED.includes(s.id) && !s.id.startsWith('fat')).filter((_, i) => i % 2 === 0).slice(0, 44) : CATALOGUE;
  const salon = hang(stairSpots({ tier }), { seed: 1847, apart: low ? 6 : 9, kinds: KINDS, pool }).map((s) => ({ ...s, frame: low ? 'gilt' : undefined }));
  // (the Entrance Hall's portraits at eye height that watch you: their three faces in the Fat Lady's atlas)
  if (!low)
    salon
      .filter((s) => s.subject && s.at[1] < 3.2 && watches(s.subject) && !s.subject.includes('@'))
      .slice(0, HALL_WATCHERS)
      .forEach((s) => Object.assign(s, { group: 'lady', fine: true, also: turned(s.subject) }));
  // (on low, one atlas of small cells for the lot: one draw, as the old portraits were)
  const all = [...frameSpots, fruit, ...salon].map((s) => (low ? { ...s, fine: false, group: 'all', frame: s.frame === 'oval' ? 'gilt' : s.frame } : s));
  const gallery = createGallery({ frames: all, kit, renderer, tier, rt });
  // a suit of armour in each bay of the Entrance Hall’s north wall, keeping watch over the floor
  for (const x of [-10, -6, -2, 2, 6, 10]) armour(kit, { at: [x, 0, -H + 0.75], ry: 0 });
  // the frames that may watch, each with who is in it now and which way they look
  const watchers = (low ? frameSpots.filter((f) => f.subject === EYES) : [...frameSpots, ...all.filter((s) => s.group === 'lady' && !frameSpots.includes(s) && s.id !== 'fruit')]).map((f) => ({ id: f.id, at: f.at, ry: f.ry ?? 0, who: f.subject, looking: 0 }));
  const byId = new Map(watchers.map((w) => [w.id, w]));
  const can = (w) => (low ? w.who === EYES : watches(w.who));
  // (the room asks for the Fat Lady every frame: a sitter already there keeps the way she is looking)
  const show = (frameId, subjectId) => {
    const w = byId.get(frameId);
    const who = subjectId ?? 'empty';
    if (w) {
      if (w.who === who) return true;
      w.who = who;
      w.looking = 0;
    }
    return gallery.show(frameId, who);
  };
  return {
    gallery,
    frameSpots,
    ladyLight,
    watchers,
    count: gallery.count,
    show,
    // the sitters’ eyes after you: which side of each frame you are on, along its wall, while you are near it
    look(camera, origin) {
      if (!camera) return;
      for (const w of watchers) {
        if (!can(w)) continue;
        const dx = camera.position.x - origin[0] - w.at[0];
        const dy = camera.position.y - origin[1] - w.at[1];
        const dz = camera.position.z - origin[2] - w.at[2];
        const along = Math.cos(w.ry) * dx - Math.sin(w.ry) * dz;
        const near = dx * dx + dy * dy + dz * dz < NEAR * NEAR;
        // (a little dead ground either side of square on, so a sitter doesn't flick between the two)
        const want = !near ? 0 : along > SIDE ? 1 : along < -SIDE ? -1 : w.looking === 0 ? 0 : Math.abs(along) < 0.5 ? 0 : w.looking;
        if (want === w.looking) continue;
        w.looking = want;
        gallery.show(w.id, want ? `${w.who}@${want}` : w.who);
      }
    },
  };
}
