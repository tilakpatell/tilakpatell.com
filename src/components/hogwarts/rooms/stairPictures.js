// The Grand Staircase’s pictures (the owner’s “more pictures”): its walls
// hung floor to ceiling, crowded the way a school’s old staircase is, every
// bay between the pilasters on every floor a hang of portraits, landscapes,
// still lifes, hunts and feasts in gilt, oak, black and oval frames, clear of
// the windows, the great doors, the landings’ doors and torches and the
// platforms’ undersides. The named sitters (rules/portraits.js) keep their
// frames by the landings, painted sharp; the wanderer still walks between
// them; Violet’s eyes follow you along the wall. The Fat Lady hangs on her
// door, a bowl of fruit by the kitchens’.
//
//   stairPictures({ kit, renderer, tier, rt, pstate }) → { gallery, frameSpots, show(frameId, subjectId | null), look(camera, origin) }
//     frameSpots: the named frames (and the Fat Lady’s), as the room’s wanderer and lines read them

import { SUBJECTS, FRAMES } from '../rules/portraits';
import { CATALOGUE, hang } from '../rules/paintings';
import { LANDINGS } from '../rules/staircases';
import { SHAFT, frameAt, landingAt } from './plan/staircase';
import { createGallery } from './paintings';
import { wallSpots } from './paintings/walls';
import { armour } from './dressing/armour';

const H = SHAFT.half;
const F = SHAFT.floor;
const OFF = 0.08; // m the pictures’ faces stand off the wall
const EYES = 'violet';
const NAMED = [...SUBJECTS.map((s) => s.id), 'empty', `${EYES}@-1`, `${EYES}@1`];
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
  const frameSpots = FRAMES.map((id) => ({ id, ...frameAt(id), subject: pstate.at[id] ?? 'empty', fine: true, group: 'named', also: NAMED, frame: 'gilt' }));
  const lady = landingAt('7w');
  frameSpots.push({ id: 'fatlady', at: [-H + OFF, lady.at[1] + 1.45, lady.at[2]], ry: Math.PI / 2, w: 1.5, h: 2.3, subject: 'fatlady', fine: true, group: 'lady', also: ['fatladyBack'], frame: 'gilt' });
  const fruit = { id: 'fruit', at: [H - OFF, 1.7, 3], ry: -Math.PI / 2, w: 1.0, h: 0.8, subject: 's0', fine: true, group: 'lady', frame: low ? 'gilt' : 'oak' };
  // (low’s pool is half the catalogue, so its one atlas holds them all)
  const pool = low ? CATALOGUE.filter((s) => KINDS.includes(s.kind) && !NAMED.includes(s.id) && !s.id.startsWith('fat')).filter((_, i) => i % 2 === 0).slice(0, 44) : CATALOGUE;
  const salon = hang(stairSpots({ tier }), { seed: 1847, apart: low ? 6 : 9, kinds: KINDS, pool }).map((s) => ({ ...s, frame: low ? 'gilt' : undefined }));
  // (on low, one atlas of small cells for the lot: one draw, as the old portraits were)
  const all = [...frameSpots, fruit, ...salon].map((s) => (low ? { ...s, fine: false, group: 'all', frame: s.frame === 'oval' ? 'gilt' : s.frame } : s));
  const gallery = createGallery({ frames: all, kit, renderer, tier, rt });
  // a suit of armour in each bay of the Entrance Hall’s north wall, keeping watch over the floor
  for (const x of [-10, -6, -2, 2, 6, 10]) armour(kit, { at: [x, 0, -H + 0.75], ry: 0 });
  const violet = frameSpots.find((f) => f.subject === EYES);
  let looking = 0;
  return {
    gallery,
    frameSpots,
    count: gallery.count,
    show: (frameId, subjectId) => gallery.show(frameId, subjectId ?? 'empty'),
    // Violet’s eyes after you: which side of her frame you are on, along the wall
    look(camera, origin) {
      if (!violet || !camera) return;
      const dx = camera.position.x - origin[0] - violet.at[0];
      const dz = camera.position.z - origin[2] - violet.at[2];
      const along = Math.cos(violet.ry) * dx - Math.sin(violet.ry) * dz;
      const want = along > 1.2 ? 1 : along < -1.2 ? -1 : looking === 0 ? 0 : Math.abs(along) < 0.5 ? 0 : looking;
      if (want === looking) return;
      looking = want;
      gallery.show(violet.id, want ? `${EYES}@${want}` : EYES);
    },
  };
}
