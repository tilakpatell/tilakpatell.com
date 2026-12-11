// Ground residents can interrupt their authored routine. Aircraft and wildlife
// keep their flight and animal brains. A combatant always keeps its orders.
const roles = new Set(['patrol', 'settler', 'hostile', 'wander']);
export function nearestContact(actors, at, target = null) {
  let chosen = null;
  let distance = 5;
  for (const actor of actors) {
    if (target !== null && actor.id !== target) continue;
    if (!roles.has(actor.role) || (actor.row.body && actor.row.body !== 'person')) continue;
    const d = Math.hypot(actor.b.x - at[0], actor.b.y - at[1], actor.b.z - at[2]);
    if (d < distance) {
      chosen = actor;
      distance = d;
    }
  }
  return chosen;
}

export function speak(actor, action, at, time) {
  const name = actor.row.name ?? actor.kind;
  if (actor.role === 'hostile') return `${name} refuses the call.`;
  if (actor.contact?.mode === 'withdraw' && actor.contact.until > time) return `${name} declines to stop.`;
  const dx = actor.b.x - at[0], dz = actor.b.z - at[2];
  const length = Math.hypot(dx, dz);
  const dir = length ? { x: dx / length, z: dz / length } : { x: Math.sin(actor.b.yaw ?? 0), z: Math.cos(actor.b.yaw ?? 0) };
  if (action === 'challenge') {
    actor.contact = { mode: 'withdraw', until: time + 8, dir };
    return `${name} backs away.`;
  }
  actor.contact = { mode: 'listen', until: time + 5, face: Math.atan2(-dir.x, -dir.z) };
  if (action === 'greet') {
    actor.recognizes = true;
    return `${name} stops to greet you.`;
  }
  return actor.recognizes ? `${name} recognizes you and stops to listen.` : `${name} pauses to listen.`;
}

export function contactIntent(actor, time) {
  const c = actor.contact;
  if (!c || c.until <= time) return null;
  return c.mode === 'withdraw' ? { mode: c.mode, dir: c.dir, speed: 2.1 } : { mode: c.mode, face: c.face, dir: { x: 0, z: 0 }, speed: 0 };
}
