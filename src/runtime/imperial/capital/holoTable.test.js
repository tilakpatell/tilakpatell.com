import { afterEach, describe, expect, it } from 'vitest';
import * as T from 'three';
import { release } from '../../../lib/capital/flown';
import { addFriend, spawnBolt } from './battle';
import { createFight } from './fight';
import { createHoloTable } from './holoTable';
import { createWatch } from './watch';
import { HOLO_TABLE } from './holoRules';

afterEach(() => release('destroyer'));

const SIDE = {
  ships: [
    { kind: 'moncal', metres: 1200, name: 'Home One' },
    { kind: 'nebulon', metres: 300 },
  ],
  fighters: [{ kind: 'xwing', metres: 13.4 }],
};

describe('3D bridge tactical hologram table', () => {
  it('mounts cleanly onto bridge scene with zero ShaderMaterials, zero bare metals and zero loose lights', () => {
    const scene = new T.Scene();
    const watch = createWatch();
    const fight = createFight(watch);
    fight.arm(SIDE, { range: 4500, squadron: 2 });
    const table = createHoloTable({ room: { scene, maps: new Map() }, watch, fight, reduced: true });

    expect(table).not.toBeNull();
    expect(table.root.parent).toBe(scene);
    expect(table.root.position.toArray()).toEqual([...HOLO_TABLE.at]);

    let shaders = 0;
    let bareMetals = 0;
    let looseLights = 0;
    let dressedMetals = 0;
    table.root.traverse((o) => {
      if (o.isLight && !o.userData.fixture) looseLights++;
      if (o.isMesh) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (m?.isShaderMaterial) shaders++;
          if (m?.isMeshStandardMaterial) {
            if (m.userData?.deckSurface) dressedMetals++;
            else bareMetals++;
          }
        }
      }
    });
    expect(shaders).toBe(0);
    expect(bareMetals).toBe(0);
    expect(looseLights).toBe(0);
    expect(dressedMetals).toBeGreaterThan(0);

    table.dispose();
    expect(scene.children).toHaveLength(0);
  });

  it('updates live contacts, friendly squadrons, bolts and zoom range without throwing', () => {
    const scene = new T.Scene();
    const watch = createWatch();
    const fight = createFight(watch);
    fight.arm(SIDE, { range: 4800, squadron: 3 });
    watch.spawn('command');
    fight.nextTarget();
    addFriend(fight.battle, { id: 'tie-1', kind: 'tie', at: [50, -80, -240], target: 'moncal-1' });
    spawnBolt(fight.battle, { kind: 'heavy', at: [1000, 0, -200], velocity: [600, 0, 0], by: 'ship' });

    const table = createHoloTable({ room: { scene, maps: new Map() }, watch, fight, reduced: false });
    const snap = table.update(0.05);
    expect(snap.capitals).toHaveLength(2);
    expect(snap.enemyFighters).toHaveLength(3);
    expect(snap.friendlyCraft).toHaveLength(1);
    expect(snap.bolts).toHaveLength(1);

    table.setRange(15000);
    expect(table.range).toBe(15000);
    const zoomed = table.update(0.05);
    expect(zoomed.range).toBe(15000);

    // Turning the helm rotates the projected ships on the holotable.
    const beforeX = zoomed.capitals[0].pos[0];
    watch.give({ type: 'course', yaw: 1, pitch: 0, throttle: 0 });
    for (let i = 0; i < 40; i++) watch.step(0.05);
    const turned = table.update(0.05);
    expect(turned.capitals[0].pos[2]).not.toBeCloseTo(zoomed.capitals[0].pos[2], 3);
    expect(Math.hypot(turned.capitals[0].pos[0], turned.capitals[0].pos[2])).toBeCloseTo(Math.abs(beforeX), 2);

    table.dispose();
  });
});
