import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildLayout } from '../../../lib/rooms/layout';
import { DECK } from './destroyer';
import { HOLO_RADIUS, briefingHoloAnchor, createCommandHolo, projectTactical } from './commandHolo';

describe('commandHolo', () => {
  it('anchors the tactical hologram squarely inside the Briefing room with a clear standing spot', () => {
    const layout = buildLayout(DECK);
    const anchor = briefingHoloAnchor(DECK);
    expect(anchor.room).toBe('briefing');
    expect(layout.roomAt(anchor.x, 0.5, anchor.z)).toBe('briefing');
    expect(layout.roomAt(anchor.standX, 0.5, anchor.standZ)).toBe('briefing');
    const dist = Math.hypot(anchor.x - anchor.standX, anchor.z - anchor.standZ);
    expect(dist).toBeGreaterThan(1.1);
    expect(dist).toBeLessThan(2.0);
  });

  it('projects nearby planets, hostiles, allies and bolts into the Star Destroyer’s local frame', () => {
    const snap = projectTactical({
      ship: { x: 10, y: 0, z: 20, heading: 0, pitch: 0, bank: 0 },
      shield: 0.65,
      bodies: [{ id: 'home', at: [10, 0, -40], r: 12 }],
      hunters: [
        { id: 'x1', kind: 'xwing', at: [30, 5, -10], threat: 1 },
        { id: 'a1', kind: 'awing', at: [-20, -4, 0], threat: 0.4 },
      ],
      wingmen: [{ id: 't1', kind: 'tie', pos: { x: 14, y: 2, z: 12 }, alive: true }],
      bolts: [{ at: [20, 2, 0], vel: [-10, 0, 15] }],
    });

    expect(snap.threat).toBe('combat');
    expect(snap.counts).toEqual({ hostiles: 2, allies: 1, bodies: 1, capitals: 0 });
    expect(snap.ship.shield).toBeCloseTo(0.65);
    expect(snap.nearestHostile).not.toBeNull();
    expect(snap.blips.length).toBe(4);
    expect(snap.bolts.length).toBe(1);
    for (const blip of snap.blips) {
      expect(Math.hypot(blip.x, blip.z)).toBeLessThanOrEqual(HOLO_RADIUS + 1e-6);
    }
    // Heading 0 looks toward −z, so body at (10, 0, −40) projects dead ahead (−z, x = 0).
    const body = snap.blips.find((b) => b.role === 'body');
    expect(body.x).toBeCloseTo(0, 4);
    expect(body.z).toBeLessThan(0);
  });

  it('rotates projected blips with the Star Destroyer’s heading', () => {
    // Heading +pi/2 faces −x, so a hostile at (−30, 0, 0) should project dead ahead (−z).
    const snap = projectTactical({
      ship: { x: 0, y: 0, z: 0, heading: Math.PI / 2, pitch: 0, bank: 0 },
      hunters: [{ id: 'h1', kind: 'xwing', at: [-30, 0, 0] }],
    });
    const hostile = snap.blips.find((b) => b.role === 'hostile');
    expect(Math.abs(hostile.x)).toBeLessThan(1e-4);
    expect(hostile.z).toBeLessThan(0);
  });

  it('returns calm state safely when no ship or hostiles are present', () => {
    const empty = projectTactical({ ship: null });
    expect(empty.threat).toBe('calm');
    expect(empty.blips).toEqual([]);
    expect(empty.bolts).toEqual([]);
  });

  it('builds a clean 3D hologram with zero ShaderMaterials and updates without throwing', () => {
    const holo = createCommandHolo({ tier: 'high' });
    let shaderCount = 0;
    holo.root.traverse((obj) => {
      for (const m of [].concat(obj.material ?? [])) {
        if (m instanceof THREE.ShaderMaterial) shaderCount++;
      }
    });
    expect(shaderCount).toBe(0);

    const snap = projectTactical({
      ship: { x: 0, y: 0, z: 0, heading: 0 },
      shield: 0.25,
      bodies: [{ id: 'earth', at: [0, 0, -50], r: 10 }],
      hunters: [{ id: 'x1', kind: 'xwing', at: [20, 4, -20], threat: 1 }],
      wingmen: [{ id: 't1', kind: 'tie', pos: { x: -10, y: 2, z: -15 }, alive: true }],
      bolts: [{ at: [10, 2, -10], vel: [0, 0, 20] }],
    });
    holo.update(0.016, snap);
    const hostiles = holo.root.getObjectByName('command-holo-hostiles');
    const allies = holo.root.getObjectByName('command-holo-allies');
    const bodies = holo.root.getObjectByName('command-holo-bodies');
    expect(hostiles.count).toBe(1);
    expect(allies.count).toBe(1);
    expect(bodies.count).toBe(1);

    holo.update(0.016, projectTactical({ ship: { x: 0, y: 0, z: 0, heading: 0 } }));
    expect(hostiles.count).toBe(0);
    holo.dispose();
  });
});
