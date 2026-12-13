// Getting on a broom and off it again, as a timeline (the design’s §4.6),
// pure: the drawing (play/broom.js, play/ride.js) reads how far along each
// part is and poses the broom and the rider by it.
//
// On: the broom jumps from where it lay to your right hand (`hand`), you
// slide it under you and sit astride (`astride`, the riding pose coming in
// as the standing one goes), and push off, a little crouch and up to the
// hover (`lift`). The keys fly it only once you are up (`held` till then).
// Off: you touch down, your feet go to the ground and you stand (`lift`
// back to nothing, then `astride`), the broom comes out from under you into
// your right hand (`hand` back) and is laid at your feet (`lay`).
//
//   MOUNT, DISMOUNT → { [part]: seconds }, in their order; MOUNT_T, DISMOUNT_T their sums
//   newRide(phase) → { phase: 'mount' | 'ride' | 'dismount' | 'off', t }
//   stepRide(ride, dt) → the ride after dt (a mount ends riding, a dismount off)
//   poseOf(ride) → { hand, astride, lift, lay, crouch, held } each 0…1 (held a boolean)
//   partOf(t, a, b) → how far t is through [a, b], eased (0 before, 1 after)
//   partsOf(ride) → what the drawing moves, each 0…1: { held (the broom from
//     where it lies to your hand), under (from your hand to under you),
//     astride (the body from standing to sat), lift (the feet from the
//     ground to the stirrups), crouch, left, right (each hand on the broom) }

export const MOUNT = { hand: 0.32, astride: 0.38, lift: 0.4 };
export const DISMOUNT = { lift: 0.28, astride: 0.3, hand: 0.24, lay: 0.3 };
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
export const MOUNT_T = sum(MOUNT);
export const DISMOUNT_T = sum(DISMOUNT);

const clamp01 = (v) => (v <= 0 ? 0 : v >= 1 ? 1 : v);
const ease = (k) => k * k * (3 - 2 * k);
export const partOf = (t, a, b) => (b <= a ? (t >= b ? 1 : 0) : ease(clamp01((t - a) / (b - a))));

export const newRide = (phase = 'mount') => ({ phase, t: 0 });

export function stepRide(r, dt) {
  if (r.phase === 'ride' || r.phase === 'off') return r;
  const t = r.t + Math.max(0, dt);
  if (r.phase === 'mount' && t >= MOUNT_T) return { phase: 'ride', t: 0 };
  if (r.phase === 'dismount' && t >= DISMOUNT_T) return { phase: 'off', t: 0 };
  return { ...r, t };
}

const RIDING = Object.freeze({ hand: 1, astride: 1, lift: 1, lay: 0, crouch: 0, held: false });
const OFF = Object.freeze({ hand: 0, astride: 0, lift: 0, lay: 1, crouch: 0, held: true });

export function poseOf(r) {
  if (r.phase === 'ride') return RIDING;
  if (r.phase === 'off') return OFF;
  const t = r.t;
  if (r.phase === 'mount') {
    const a = MOUNT.hand;
    const b = a + MOUNT.astride;
    const lift = partOf(t, b, MOUNT_T);
    // (the crouch before the push: down and back up over the first part of the lift)
    const k = clamp01((t - b) / (MOUNT.lift * 0.45));
    return { hand: partOf(t, 0, a), astride: partOf(t, a, b), lift, lay: 0, crouch: t > b && k < 1 ? Math.sin(Math.PI * k) : 0, held: true };
  }
  const a = DISMOUNT.lift;
  const b = a + DISMOUNT.astride;
  const c = b + DISMOUNT.hand;
  return { hand: 1 - partOf(t, b, c), astride: 1 - partOf(t, a, b), lift: 1 - partOf(t, 0, a), lay: partOf(t, c, DISMOUNT_T), crouch: 0, held: true };
}

// (the same parts read for the drawing: getting off runs the broom’s way back
// in the dismount’s own order, so `hand` is when it comes out from under you
// and `lay` when it leaves your hand)
export function partsOf(r) {
  const p = poseOf(r);
  const off = r.phase === 'dismount';
  return {
    held: off ? 1 - p.lay : p.hand,
    under: off ? p.hand : p.astride,
    astride: p.astride,
    lift: p.lift,
    crouch: p.crouch,
    left: off ? p.hand : p.astride,
    right: off ? 1 - p.lay : p.hand,
  };
}
