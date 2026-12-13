// An emergency borrows a person's feet, not its ordinary purpose. A single
// snapshot survives repeated scares; its place is free until it can return.
// Pure: the drawing and the clock belong to actors.js.
import { release, reserve, spotOf } from '../../../lib/ai/needs';

export const activeThreat = (b, t) => (b.hold ?? -Infinity) > t || (b.flee?.until ?? -Infinity) > t || (b.chase?.until ?? -Infinity) > t;

const freePlace = (b) => {
  const q = b.use?.want ?? b.want;
  if (q) release(q, b);
  b.use = null;
  b.want = null;
};

export function interruptRoutine(b, spec) {
  if (spec.still || b.interrupted) return false;
  b.interrupted = {
    to: b.to ? [...b.to] : null, at: [b.x, b.z], leg: b.leg,
    want: b.use?.want ?? b.want ?? null, remaining: Boolean(b.use) || b.resumeWait != null,
    wait: b.resumeWait ?? b.wait, zone: spec.zone ?? null,
  };
  b.riseAfter = Boolean(b.use?.want.base);
  freePlace(b);
  b.to = null;
  b.wait = 0;
  b.resumeWait = null;
  return true;
}

// Called after the last threat expires, before choosing another task. No
// movement happens here: even a chair is reached again by ordinary walking.
export function resumeRoutine(b, spec, places) {
  const saved = b.interrupted;
  if (!saved) return false;
  b.interrupted = null;
  b.riseAfter = false;
  b.to = null;
  b.wait = 0;
  b.resumeWait = null;
  b.leg = saved.leg;
  if (saved.zone !== (spec.zone ?? null)) return false;
  if (saved.want) {
    const q = saved.want;
    if (!places?.includes(q) || (q.zone ?? null) !== (spec.zone ?? null) || !reserve(q, b)) {
      b.last = q.id;
      return false;
    }
    b.want = q;
    b.to = [...spotOf(q, b)];
    b.resumeWait = saved.remaining ? Math.max(0, saved.wait) : null;
  } else {
    b.to = saved.to ?? saved.at;
    b.resumeWait = !saved.to || saved.remaining ? Math.max(0, saved.wait) : null;
  }
  return true;
}

export function abandonRoutine(b) {
  freePlace(b);
  b.interrupted = null;
  b.resumeWait = null;
  b.riseAfter = false;
  b.to = null;
  b.wait = 0;
  b.flee = null;
  b.chase = null;
  b.hold = null;
}

// Named identities survive reordering; unnamed people belong to an authored
// placement and copy. The whole tuple avoids ambiguous concatenated names.
export const actorKey = (world, spec, row, copy) => JSON.stringify([String(world), spec.id ? ['id', spec.id, copy] : [spec.kind, spec.zone ?? null, spec.at ?? spec.path?.[0] ?? null, row, copy]]);

// Sound has no identity. A witnessed source has an explicit author, a floor
// and a zone; only a clear line in the forward half-plane identifies it.
// Very close sources can be noticed beside the head, still never through a wall.
export function witnesses(me, event, seesThrough) {
  const p = event.at;
  if (event.by !== 'player' || !p || !Number.isFinite(p.y) || !Number.isFinite(me.y)) return false;
  if ((me.zone ?? null) !== (event.zone ?? null) || Math.abs(p.y - me.y) > 4) return false;
  const dx = p.x - me.x;
  const dz = p.z - me.z;
  const d = Math.hypot(dx, dz);
  if (d > 35 || (d > 2 && dx * Math.sin(me.yaw) + dz * Math.cos(me.yaw) < 0)) return false;
  return Boolean(seesThrough?.(me, p));
}
