// The plot’s layer on the holotable as plain numbers: where each enemy capital, each wing’s lead, the
// flagship, the selection and each order’s line stand in the hologram’s volume, and what a ray from the
// eye meets there. Pure, no three.js: ./rtsOverlay.js draws from it. The layout is made once and written
// in place a frame (nothing allocated by the plot itself); a pick is a ray against spheres and the table’s
// plane, sized in screen pixels so a wing is a target a thumb can find on a tablet.
//
//   createLayout() → layout   { foes: [slot], nFoes, wings: [slot], nWings, flagship, selected, broadside, grid }
//     a foe slot: { id, pos, r, hull, shields } (shares 0 … 1); a wing slot: { id, pos, r, order ('attack' |
//     'move' | 'escort' | null), end, hasEnd }; flagship: { pos, r }; selected: { on, kind, id, pos, r };
//     grid: { y, radius, perMetre }   (the volume’s frame: the projector’s, bow −z, metres of the table)
//   layOut(layout, { rts, battle, shipPose, project, scaleForHull, range, radius }) → layout
//     project(worldAt, shipPose, { range, radius }) → { pos } and scaleForHull(metres, { range, radius, small })
//     are the holotable’s own (#3477’s holoRules.js), handed in: the plot keeps no scale of its own
//   pickPlot(ray, layout, { perPx, minPx = PICK_PX }) → { kind: 'foe' | 'wing' | 'flagship' | 'grid', id, at,
//     shipAt } | null   ray: { origin, dir (unit) } in the volume’s frame; perPx(d): the volume’s metres a screen
//     pixel spans at distance d; the best centred sphere wins, else the plane (shipAt: metres in the ship’s frame)
//   MAX_FOES, MAX_WINGS, PICK_PX

import { HULLS } from '../../../data/hulls';

export const MAX_FOES = 12;
export const MAX_WINGS = 4;
// the least radius of a pick in screen pixels (44 px across: a touch target)
export const PICK_PX = 22;

const v3 = () => [0, 0, 0];
const set = (out, p) => ((out[0] = p[0]), (out[1] = p[1]), (out[2] = p[2]), out);

export function createLayout() {
  return {
    foes: Array.from({ length: MAX_FOES }, () => ({ id: null, pos: v3(), r: 0, hull: 0, shields: 0 })),
    nFoes: 0,
    wings: Array.from({ length: MAX_WINGS }, () => ({ id: null, pos: v3(), r: 0, order: null, end: v3(), hasEnd: false })),
    nWings: 0,
    flagship: { pos: v3(), r: 0 },
    selected: { on: false, kind: null, id: null, pos: v3(), r: 0 },
    broadside: false,
    grid: { y: 0, radius: 0, perMetre: 0 },
    // (the options handed to the holotable’s own projection and scale, kept so a frame makes none)
    opts: { range: 0, radius: 0 },
    small: { range: 0, radius: 0, small: true },
    big: { range: 0, radius: 0, small: false },
  };
}

const sized = (o, range, radius) => ((o.range = range), (o.radius = radius), o);

// the wing’s lead: its first craft, as #3477’s launch writes it or the launch event named it
function leadOf(rts, friends, id) {
  for (const f of friends) if ((f.wing ?? rts.launched[f.id]) === id) return f;
  return null;
}

function slotOf(layout, want) {
  if (!want) return null;
  if (want.type === 'flagship') return layout.flagship;
  const list = want.type === 'foe' ? layout.foes : layout.wings;
  const n = want.type === 'foe' ? layout.nFoes : layout.nWings;
  for (let i = 0; i < n; i++) if (list[i].id === want.id) return list[i];
  return null;
}

// a point of the ship’s frame in space, written into `out` (./space.js’s fromShip, without its arrays)
const scratch = v3();
function fromShipInto(out, { at, yaw, pitch }, [x, y, z]) {
  const cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw);
  const y1 = y * cp - z * sp, z1 = y * sp + z * cp;
  out[0] = x * cy - z1 * sy + at[0];
  out[1] = y1 + at[1];
  out[2] = x * sy + z1 * cy + at[2];
  return out;
}

const share = (now, max) => (max > 0 ? Math.min(1, Math.max(0, now / max)) : 0);

export function layOut(layout, { rts, battle, shipPose, project, scaleForHull, range, radius }) {
  const opts = sized(layout.opts, range, radius);
  const small = sized(layout.small, range, radius);
  const big = sized(layout.big, range, radius);
  layout.grid.radius = radius;
  layout.grid.perMetre = radius / Math.max(1, range);
  set(layout.flagship.pos, project(shipPose.at, shipPose, opts).pos);
  layout.flagship.r = scaleForHull(HULLS.destroyer.metres, big) * 0.5;
  let n = 0;
  for (const f of battle?.foes ?? []) {
    if (f.small || f.hull <= 0 || n >= MAX_FOES) continue;
    const s = layout.foes[n++];
    s.id = f.id;
    set(s.pos, project(f.at, shipPose, opts).pos);
    s.r = scaleForHull(f.metres ?? f.radius * 3, big) * 0.5;
    s.hull = share(f.hull, f.hullMax ?? f.hull);
    s.shields = share(f.shields, f.shieldsMax ?? 0);
  }
  layout.nFoes = n;
  n = 0;
  const friends = battle?.friends ?? [];
  for (const id in rts.wings) {
    if (n >= MAX_WINGS) break;
    const lead = leadOf(rts, friends, id);
    if (!lead) continue;
    const s = layout.wings[n++];
    const order = rts.wings[id];
    s.id = id;
    set(s.pos, project(lead.at, shipPose, opts).pos);
    s.r = scaleForHull(lead.metres ?? 10, small) * 2;
    s.order = order?.type ?? null;
    s.hasEnd = false;
    if (order?.type === 'attack') {
      let foe = null;
      for (const f of battle.foes) if (f.id === order.targetId) foe = f;
      if (foe) set(s.end, project(foe.at, shipPose, opts).pos), (s.hasEnd = true);
    } else if (order?.type === 'move') {
      set(s.end, project(fromShipInto(scratch, shipPose, order.at), shipPose, opts).pos);
      s.hasEnd = true;
    }
  }
  layout.nWings = n;
  const sel = layout.selected;
  const want = rts.selected;
  const slot = slotOf(layout, want);
  sel.on = !!slot;
  sel.kind = slot ? want.type : null;
  sel.id = slot ? want.id : null;
  if (slot) set(sel.pos, slot.pos), (sel.r = slot.r);
  layout.broadside = rts.maneuver === 'broadside' || want?.type === 'flagship';
  return layout;
}

// how far a ray passes from a sphere’s middle and how far along it, or null behind the eye
function along(ray, c) {
  const o = ray.origin, d = ray.dir;
  const wx = c[0] - o[0], wy = c[1] - o[1], wz = c[2] - o[2];
  const t = wx * d[0] + wy * d[1] + wz * d[2];
  if (t <= 0) return null;
  return { t, miss: Math.sqrt(Math.max(0, wx * wx + wy * wy + wz * wz - t * t)) };
}

export function pickPlot(ray, layout, { perPx, minPx = PICK_PX } = {}) {
  let best = null;
  const tryOne = (kind, id, pos, r) => {
    const a = along(ray, pos);
    if (!a) return;
    const reach = Math.max(r, perPx ? perPx(a.t) * minPx : 0);
    const score = a.miss / reach;
    if (score <= 1 && (!best || score < best.score)) best = { kind, id, at: [...pos], score };
  };
  for (let i = 0; i < layout.nFoes; i++) tryOne('foe', layout.foes[i].id, layout.foes[i].pos, layout.foes[i].r);
  for (let i = 0; i < layout.nWings; i++) tryOne('wing', layout.wings[i].id, layout.wings[i].pos, layout.wings[i].r);
  tryOne('flagship', 'flagship', layout.flagship.pos, layout.flagship.r);
  if (best) return { kind: best.kind, id: best.id, at: best.at, shipAt: null };
  const g = layout.grid;
  if (Math.abs(ray.dir[1]) < 1e-9 || !g.perMetre) return null;
  const t = (g.y - ray.origin[1]) / ray.dir[1];
  if (t <= 0) return null;
  const x = ray.origin[0] + ray.dir[0] * t, z = ray.origin[2] + ray.dir[2] * t;
  if (Math.hypot(x, z) > g.radius) return null;
  return { kind: 'grid', id: null, at: [x, g.y, z], shipAt: [x / g.perMetre, 0, z / g.perMetre] };
}
