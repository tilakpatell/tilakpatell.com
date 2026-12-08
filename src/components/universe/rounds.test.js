import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { shotLook } from './shotLooks';
import { createRounds } from './rounds';

const opts = { life: 2, punch: 8, damage: 30, homing: 2.4, targetId: null };

describe('createRounds', () => {
  it('clear() puts every round away (B11)', () => {
    const r = createRounds(new THREE.Group(), 3);
    r.launch(new THREE.Vector3(), [0, 0, -1], 30, opts);
    r.launch(new THREE.Vector3(1, 0, 0), [0, 0, -1], 30, opts);
    const on = () => r.list.filter((m) => m.visible).length;
    r.clear();
    const hit = vi.fn();
    const expire = vi.fn();
    expect([on(), r.fly(0.016, hit, expire, () => null), hit.mock.calls.length + expire.mock.calls.length]).toEqual([0, false, 0]);
  });
  it('draws each round as its look (a crew’s rack), and one launched with none as a torpedo', () => {
    const r = createRounds(new THREE.Group(), 2);
    const worn = (m) => m.children.filter((b) => b.visible).map((b) => b.name);
    const a = r.launch(new THREE.Vector3(), [0, 0, -1], 30, { ...opts, look: shotLook('cruiser', 'heavy') });
    const b = r.launch(new THREE.Vector3(), [0, 0, -1], 30, opts);
    expect([worn(a), worn(b)]).toEqual([['round:grenade'], ['round:torpedo']]);
    expect(a.userData).toMatchObject({ heavy: true, punch: 8, life: 2 });
    // (spent, then launched again as another crew's: the same round, its other body worn)
    r.clear();
    const c = r.launch(new THREE.Vector3(), [0, 0, -1], 30, { ...opts, look: shotLook('rv', 'heavy') });
    expect(c).toBe(a);
    expect(worn(c)).toEqual(['round:crystal']);
    expect(c.children).toHaveLength(2);
  });
  it('keeps one hidden body of each form in the scene for its warm-up, and takes it all away on dispose', () => {
    const parent = new THREE.Group();
    const r = createRounds(parent, 2);
    const spares = parent.getObjectByName('round:spares');
    expect([spares.visible, spares.children.map((b) => b.name)]).toEqual([false, ['round:torpedo', 'round:missile', 'round:grenade', 'round:crystal']]);
    r.dispose();
    expect(parent.children).toHaveLength(0);
  });
});
