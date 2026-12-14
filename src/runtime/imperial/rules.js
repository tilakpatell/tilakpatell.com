// Only named views can select a compartment from the shared link.
export function entryView(view) {
  if (view === 'engines') return { room: 'exterior', spot: 'Engines' };
  return { room: ['exterior', 'corridor', 'hangar', 'cockpit'].includes(view) ? view : 'bridge' };
}

// A lift at each end of the passage. A visitor standing by an aft door
// faces it before getting its prompt, so arriving never sends them back.
export function destination(room, x, z, yaw, berths = []) {
  if (room === 'cockpit') return 'hangar';
  if (room === 'hangar' && berths.some(({ boarding: [a, , b] }) => Math.hypot(x - a, z - b) < 2.78)) return 'cockpit';
  if (Math.abs(x) >= 1.65) return null;
  if (room === 'corridor' && Math.abs(z) > 15.5) return z > 0 ? 'hangar' : 'bridge';
  if (Math.cos(yaw) < -0.35 && ((room === 'bridge' && z > 6.4) || (room === 'hangar' && z > 27.8))) return 'corridor';
  return null;
}

export function walk({ bounds: [left, right, front, rear], walkable }, p, dx, dz) {
  // A slow frame mustn't skip the lip of a pit or a fighter wing.
  const steps = Math.ceil(Math.hypot(dx, dz) / 0.12);
  for (let i = 0; i < steps; i++) {
    const x = Math.max(left, Math.min(right, p.x + dx / steps));
    const z = Math.max(front, Math.min(rear, p.z + dz / steps));
    if (!walkable || walkable(x, p.z)) p.x = x;
    if (!walkable || walkable(p.x, z)) p.z = z;
  }
}

// Which scans a room takes: the 1,024 px `-sm` files where the detail level
// keeps no map over 1,024 (Low and Mid: lib/detail), on data saving, or on a
// chip that cannot hold the 4,096 px originals.
export const smallScans = ({ saveData = false, maxTexture = Infinity, cap = Infinity } = {}) => Boolean(saveData) || maxTexture < 4096 || cap <= 1024;
