import { ultra4kRatio } from '../../lib/resolution';

// The tour owns its canvas. Match the map's Ultra target and honour both
// the visitor's manual resolution reduction and the phone-only route.
export function tourRatio({ w, h, level, base, sharp = 1, phone = false }) {
  return level === 'ultra' && !phone && sharp >= 1 ? Math.max(base, ultra4kRatio({ w, h })) : base;
}

// The training room off the corridor: its size (metres), its door to the
// south (+z) and the holo-emitter ring at its centre. training.js draws it.
export const TRAINING = { radius: 9, height: 11, ring: 2.4, door: { z: 9 * Math.cos(Math.PI / 8) + 0.4, w: 2.4, h: 3.4 }, panel: 4.5 };

export const DECK_HATCH = -7.5;
// The Emperor's holocomm chamber off the corridor's starboard wall (./holocomm.js): its hatch
// opposite the training room's, 4.5 m aft of the passage's middle; its own door in its west wall,
// its landing's floor ending 5.35 m west of its middle.
export const HOLOCOMM = { panel: 4.5, door: { x: -5.35, half: 0.78 } };

// Only named views can select a compartment from the shared link (the last
// two are the capital ship's fighter, out, and a battery's seat: ./capital/rooms.js).
export function entryView(view) {
  if (view === 'engines') return { room: 'exterior', spot: 'Engines' };
  return { room: ['exterior', 'corridor', 'deck', 'hangar', 'cockpit', 'training', 'holocomm', 'sortie', 'battery', 'gunnery', 'control'].includes(view) ? view : 'bridge' };
}

// A lift at each end of the passage. A visitor standing by an aft door
// faces it before getting its prompt, so arriving never sends them back.
export function destination(room, x, z, yaw, berths = []) {
  if (room === 'cockpit') return 'hangar';
  // the training room's door is the corridor's access panel, on its west wall
  if (room === 'corridor' && x < -1.2 && Math.abs(z - TRAINING.panel) < 1.1 && Math.sin(yaw) > 0.5) return 'training';
  if (room === 'corridor' && x > 1.2 && Math.abs(z - DECK_HATCH) < 1.1 && Math.sin(yaw) < -0.5) return 'deck';
  // the holocomm chamber's hatch, on the starboard wall opposite the training room's
  if (room === 'corridor' && x > 1.2 && Math.abs(z - HOLOCOMM.panel) < 1.1 && Math.sin(yaw) < -0.5) return 'holocomm';
  if (room === 'holocomm') return x < HOLOCOMM.door.x + 0.2 && Math.abs(z) < HOLOCOMM.door.half + 0.1 && Math.sin(yaw) > 0.5 ? 'corridor' : null;
  if (room === 'training') return z > TRAINING.door.z - 1.6 && Math.abs(x) < TRAINING.door.w / 2 && Math.cos(yaw) < -0.35 ? 'corridor' : null;
  if (room === 'hangar' && berths.some(({ boarding: [a, , b] }) => Math.hypot(x - a, z - b) < 2.78)) return 'cockpit';
  if (Math.abs(x) >= 1.65) return null;
  if (room === 'corridor' && Math.abs(z) > 15.5) return z > 0 ? 'hangar' : 'bridge';
  if (Math.cos(yaw) < -0.35 && room === 'bridge' && z > 6.4) return 'corridor';
  // (the hangar's aft airlock opens onto the flight deck's passage, ./corridor.js's `flightway`)
  if (Math.cos(yaw) < -0.35 && room === 'hangar' && z > 27.8) return 'flightway';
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
// chip that cannot hold the full-size scans (4,096 px metal and cockpit,
// 2,048 px corridor wear).
export const smallScans = ({ saveData = false, maxTexture = Infinity, cap = Infinity } = {}) => Boolean(saveData) || maxTexture < 4096 || cap <= 1024;

// The walked rooms' share of the one exposure (lib/three/pictureRules'
// EXPOSURE). The rooms were lit for three's ACES drawn straight to the
// screen; through the picture's chain (./picture.js) the same lamps measured
// brighter, and at this share each room with the chain's new passes off
// lands where it was (the mean of the frame below the HUD, at the room's
// first view on High: the bridge 35 against 37, the corridor 53 against 56,
// the hangar 41 against 43, out of 255). What the chain adds is then the
// occlusion, the air and the bloom alone.
export const DECK_EXPOSURE = 0.45;
