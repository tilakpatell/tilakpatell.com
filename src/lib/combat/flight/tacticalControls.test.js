import { describe, expect, it } from 'vitest';
import { WING_ORDER_LABELS, countermeasureNote, nextMuzzle, nextWingOrder, shipVelocity, subtargetNote } from './tacticalControls';

describe('tacticalControls', () => {
  it('rotates nextMuzzle through full 3D ship heading, pitch and bank', () => {
    const out = { x: 0, y: 0, z: 0 };
    // Level ship facing -Z (heading 0): ahead is (0, 0, -1), right is (1, 0, 0)
    nextMuzzle({ x: 10, y: 5, z: 20, heading: 0, pitch: 0, bank: 0 }, { ahead: 0.4, out: 0.25 }, 1, out);
    expect(out.x).toBeCloseTo(10.25, 5);
    expect(out.y).toBeCloseTo(5, 5);
    expect(out.z).toBeCloseTo(19.6, 5);

    // Rolled 90 deg right (bank = +PI/2): right wingtip points straight down (-Y)
    nextMuzzle({ x: 0, y: 0, z: 0, heading: 0, pitch: 0, bank: Math.PI / 2 }, { ahead: 0.4, out: 0.25 }, 1, out);
    expect(out.x).toBeCloseTo(0, 5);
    expect(out.y).toBeCloseTo(-0.25, 5);
    expect(out.z).toBeCloseTo(-0.4, 5);
  });

  it('computes 3D shipVelocity including forward speed, slip and lift', () => {
    const v = shipVelocity({ heading: 0, pitch: 0, bank: 0, speed: 18, lift: 1.5, slip: [0.5, -0.2, 0.3] });
    expect(v.x).toBeCloseTo(0.5, 5);
    expect(v.y).toBeCloseTo(1.3, 5);
    expect(v.z).toBeCloseTo(-17.7, 5);
  });

  it('cycles wingman orders through attack (with foe lock), cover, form and free, skipping attack without a foe lock', () => {
    const foe = { id: 'tie-7', name: 'TIE Interceptor' };
    const friend = { id: 'f:w:1', name: 'Wingman', side: 'friend' };

    const a = nextWingOrder(null, foe);
    expect(a).toEqual({ kind: 'attack', targetId: 'tie-7', label: 'Wingmen · Attack my target (TIE Interceptor)' });
    const b = nextWingOrder(a.kind, foe);
    expect(b).toEqual({ kind: 'cover', targetId: null, label: WING_ORDER_LABELS.cover });
    const c = nextWingOrder(b.kind, foe);
    expect(c).toEqual({ kind: 'form', targetId: null, label: WING_ORDER_LABELS.form });
    const d = nextWingOrder(c.kind, foe);
    expect(d).toEqual({ kind: 'free', targetId: null, label: WING_ORDER_LABELS.free });

    // Without a lock or when locked on a friend, 'attack' is skipped cleanly to 'cover'
    expect(nextWingOrder(null, null).kind).toBe('cover');
    expect(nextWingOrder('free', friend).kind).toBe('cover');
  });

  it('formats countermeasure and subtarget HUD status notes cleanly', () => {
    expect(countermeasureNote({ deployed: true, spoofed: [{}] }, { charges: 2, maxCharges: 3 })).toBe('Flare deployed · Missile spoofed (2/3)');
    expect(countermeasureNote({ deployed: true, spoofed: [] }, { charges: 1, maxCharges: 3 })).toBe('Flare deployed (1/3)');
    expect(countermeasureNote({ deployed: false }, { charges: 2, maxCharges: 3, cool: 0.6 })).toBe('Flares cycling (2/3)');
    expect(countermeasureNote({ deployed: false }, { charges: 0, maxCharges: 3, cool: 0 })).toBe('Flares recharging');
    expect(subtargetNote({ id: 'dome-1', name: 'Port shield generator' })).toBe('Subtarget · Port shield generator');
    expect(subtargetNote(null)).toBe('No capital subsystems in range');
  });
});
