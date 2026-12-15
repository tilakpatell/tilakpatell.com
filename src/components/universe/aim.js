// Aiming at a star and jumping to it, the galaxy's way. Pure, tested in
// Node; scene.js reads it each frame.
//
// From anywhere on the map the other places are stars (farStars.js) or
// landmarks (landmarks.js); put the nose on one, within AIM_CONE, and it's
// the aim: its name shows with J to jump. A jump then comes round onto it
// first (`align`, as the galaxy's does: the ship turns until it's pointing
// true, or JUMP.align seconds have gone), then spools up and goes; the stick
// in the meantime calls it off.
//
// aimTargets(sector, at) → [{ id, at }]: everywhere in that sector there is
//   to jump to (somewhere the autopilot can go: the Sun, the
//   Twins are one place), not `at`, the place you're at
// aimFrom(from, nose, targets, keep) → { id, angle } | null: the one nearest
//   the nose within the cone (the galaxy's starAhead), of those far enough
//   off to be stars (past farStars.js's realAt: one nearer is somewhere to
//   fly to); `keep`, the one it had, is kept a little longer, so the aim
//   doesn't flick between two close ones. A hand-made place in the cone
//   always wins: a generated target (gen: true: a system round the ship, or
//   a star or galaxy of the sky, mapSky.js's, with how bright it is, `seen`)
//   is aimed at only with none in it, and then the one the nose is truest
//   on, a bright one over a faint one beside it, `keep` unless another is
//   clearly truer (the hand-made worlds stay one jump away). With none of either in
//   the cone, `keep` is still the aim out to AIM_HOLD, nearly twice as wide
//   (the fine aim's design, 2026-12-03: a nudge too many doesn't lose it)
// jumpPhase(jump, { aligned, age, input }) → 'align' | 'spool' | 'cancel'
// jumpLock(jump, aligned) → 0 … 1: how far a jump coming round onto its star has come, for the ring that fills
//   as it does (sky/twinkle.js): the angle closed from where it started (`jump.from`, radians, kept on it the first
//   time it's asked) to JUMP.aligned's, or its time toward JUMP.align, whichever is further on; 1 once it spools
// nameShows({ id, k, near, station, picked, viewAll, onFoot, noseDot, aimed }) → whether a
//   place's name shows: all of them with the whole map in view (or no
//   ship); else one on approach (`near`: within NAME_NEAR of its reaches, nameNear), picked, aimed
//   at or gone to; else, flying, a star within NAME_CONE of the nose
//   (noseDot: the cosine to it), but never a far station (out there it's
//   not drawn at all), and none while the nose is on
//   another (`aimed`, its id: the aim or a jump's star): then the sky names
//   the one J goes to, not every star beside it (the owner, 2026-12-08: the
//   names where the ship points were “too large and sometimes weird”)

import { FAR_STARS, realAt } from './farStars';
import { LANDMARKS } from './landmarks';
import { SOLAR_SOLIDS } from './solarGoals';
import { isGoal } from './ship';
import { WONDERS, reachOf } from './deep';
import { AIM_HOLD, starAhead } from '../galaxy/systems';
import { NEIGHBOURHOODS, NEIGHBOURHOOD_OF } from './neighbourhoods';

const AIM_CONE = 0.06; // radians either side of the nose
const STICK = 0.012; // how much nearer another must be to take the aim
export { AIM_HOLD }; // how far off the nose the one it had is still the aim, with none in the cone
export const JUMP = { align: 4.5, aligned: 0.996 };
export const NAME_CONE = 0.14; // radians (8°): a far star's name shows this near the nose
// A place is on approach within NAME_NEAR of its reaches (the galaxy's own, galaxy/scene.js). Being drawn as itself
// (farStars.js's kOf under 1, out to 20 reaches) is not enough: from the home system every world and station is
// drawn as itself, and all their names stood over the flight. The owner, 2026-12-15: "I dont like how the current
// sky highlights our custom planets ... If we want to go there we will see the name or open the map".
export const NAME_NEAR = 8;
// nameNear(dist, reach, k) → whether a place `dist` off (from its middle) is on approach: within NAME_NEAR of its
//   reach; one with no reach known, only once it is wholly itself (k 0)
export const nameNear = (dist, reach, k = 1) => (reach > 0 ? dist < NAME_NEAR * reach : k <= 0);

const wonder = (id) => WONDERS.find((w) => w.id === id) ?? null;
const ALL = [
  ...FAR_STARS.filter((p) => !p.station).map((p) => ({ id: p.id, at: p.at, reach: p.reach, sector: p.sector })),
  ...SOLAR_SOLIDS.map(({ id, at, r }) => ({ id, at, reach: r, sector: 'main' })),
  ...[...new Map(LANDMARKS.map((l) => [l.id, l])).values()].filter((l) => l.id !== 'sun').map((l) => ({
    id: l.id, at: wonder(l.id).at, reach: reachOf(wonder(l.id)), sector: l.sector,
  })),
].filter((t) => t.at && isGoal(t.id));

// (the map asks every frame: each sector's list, without the place you're
// at, made once and kept; read, never written)
const targetLists = new Map(); // sector → (the place you're at → list)
export const aimTargets = (sector, at) => {
  let bySector = targetLists.get(sector);
  if (!bySector) targetLists.set(sector, (bySector = new Map()));
  let list = bySector.get(at);
  if (!list) bySector.set(at, (list = ALL.filter((t) => t.sector === sector && t.id !== at).map(({ id, at: where, reach }) => ({ id, at: where, reach }))));
  return list;
};

// (the ways to each, written over from call to call: starAhead reads them
// and keeps none, and they were a record and a list a place every frame)
const dirs = [];
const pool = [];
const realArg = { reach: 0 }; // (realAt's question, kept)
// (square roots, not Math.hypot: the aim runs over every target round the ship each frame, a couple of thousand)
const nl = (v) => Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1;
const clamp1 = (v) => (v < -1 ? -1 : v > 1 ? 1 : v);
export function aimFrom(from, nose, targets, keep = null) {
  return handMade(from, nose, targets, keep) ?? generated(from, nose, targets, keep) ?? held(from, nose, targets, keep);
}
// (the one it had, of either kind, still a star and within AIM_HOLD of the nose)
function held(from, nose, targets, keep) {
  if (keep === null) return null;
  const len = nl(nose);
  for (const t of targets) {
    if (t.id !== keep) continue;
    const dx = t.at[0] - from[0];
    const dy = t.at[1] - from[1];
    const dz = t.at[2] - from[2];
    const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    if (t.reach != null) {
      realArg.reach = t.reach;
      if (l < realAt(realArg)) return null;
    }
    const angle = Math.acos(clamp1((dx * nose[0] + dy * nose[1] + dz * nose[2]) / (l * len)));
    return angle <= AIM_HOLD ? { id: t.id, angle } : null;
  }
  return null;
}
// (a generated one: the one the nose is truest on in the cone, a bright one drawing it from further off than a
// faint one does (lib/space/starSky.js's pickSeen); the one it had is kept unless another is clearly truer. A
// star of the sky says how bright it is (`seen`); a system round the ship is as bright as it is near)
const DRAW = 0.35;
const NEAR = 18000;
function generated(from, nose, targets, keep) {
  const cos = Math.cos(AIM_CONE);
  const len = nl(nose);
  let best = null;
  let bestScore = Infinity;
  for (const t of targets) {
    if (!t.gen) continue;
    const dx = t.at[0] - from[0];
    const dy = t.at[1] - from[1];
    const dz = t.at[2] - from[2];
    const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    const c = (dx * nose[0] + dy * nose[1] + dz * nose[2]) / (l * len);
    if (c < cos) continue;
    if (t.reach != null) {
      realArg.reach = t.reach;
      if (l < realAt(realArg)) continue;
    }
    const angle = Math.acos(Math.min(1, c));
    const seen = t.seen ?? Math.min(1, NEAR / l);
    const score = (t.id === keep ? angle - STICK : angle) / (DRAW + seen);
    if (score < bestScore) {
      bestScore = score;
      best = { id: t.id, angle };
    }
  }
  return best;
}
function handMade(from, nose, targets, keep) {
  let n = 0;
  for (const t of targets) {
    if (t.gen) continue;
    const dx = t.at[0] - from[0];
    const dy = t.at[1] - from[1];
    const dz = t.at[2] - from[2];
    const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    // (only a star: a place near enough to be itself is somewhere to fly to)
    if (t.reach != null) {
      realArg.reach = t.reach;
      if (l < realAt(realArg)) continue;
    }
    const d = pool[n] ?? (pool[n] = { id: null, dir: [0, 0, 0] });
    d.id = t.id;
    d.dir[0] = dx / l;
    d.dir[1] = dy / l;
    d.dir[2] = dz / l;
    dirs[n++] = d;
  }
  dirs.length = n;
  return starAhead(null, nose, { within: AIM_CONE, keep, stick: STICK, dirs });
}

// The sight and motion cues belong to free flight while the ship comes
// round, and while its drive strains against a black hole's grip (it is
// still flying, held). From spool onwards the jump draws its own picture.
export const jumpCoversFlight = (jump) => Boolean(jump && jump.phase !== 'align' && jump.phase !== 'strain');

export function jumpPhase(jump, { aligned, age, input }) {
  if (jump.phase !== 'align') return jump.phase;
  if (input) return 'cancel';
  return aligned > JUMP.aligned || age > JUMP.align ? 'spool' : 'align';
}

export function jumpLock(jump, aligned) {
  if (!jump) return 0;
  if (jump.phase !== 'align') return 1;
  const angle = Math.acos(clamp1(Number.isFinite(aligned) ? aligned : 1));
  jump.from ??= angle;
  const true_ = Math.acos(JUMP.aligned);
  const turned = jump.from > true_ ? (jump.from - angle) / (jump.from - true_) : 1;
  return Math.min(1, Math.max(0, turned, (jump.age ?? 0) / JUMP.align));
}

// A neighbourhood far off is a few stars in one spot (neighbourhoods.js):
// only its first world names it there, the rest when you're close, or picked
const SPEAKS = new Set(NEIGHBOURHOODS.map((n) => Object.keys(n.members)[0]));
export const crowded = (id, k) => k >= 1 && Boolean(NEIGHBOURHOOD_OF[id]) && !SPEAKS.has(id);

export function nameShows({ id = null, k, near = false, station, picked, viewAll, onFoot, noseDot, aimed = null }) {
  if (picked) return true;
  if (crowded(id, k)) return false;
  if (viewAll || near) return true;
  if (station || onFoot) return false;
  if (aimed !== null && aimed !== id) return false;
  return noseDot > Math.cos(NAME_CONE);
}
