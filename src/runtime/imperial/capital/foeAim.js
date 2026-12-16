// How a foe's gun lays itself on the ship, in its mount's own frame (y the foe's up): the barrels'
// elevation toward a point, held inside the gun's limits, and a step toward a wanted angle at a slew.
// Pure. ./fightDraw.js turns the turret (yaw) and, where a gun has barrels of their own (the site's gun
// kit: src/components/galaxy/capitalFoes.js's kitTurrets), lifts them (pitch).
//
//   elevation(local, [least, most]) → radians   up from the mount's level toward `local`, clamped
//   slewTo(now, want, step) → the angle moved from `now` toward `want` by at most `step`

export function elevation(local, [least, most]) {
  const flat = Math.hypot(local.x, local.z);
  const up = Math.atan2(local.y, flat || 1e-9);
  return Math.min(most, Math.max(least, up));
}

export const slewTo = (now, want, step) => now + Math.sign(want - now) * Math.min(Math.abs(want - now), Math.max(0, step));
