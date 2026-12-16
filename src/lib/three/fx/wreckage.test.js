import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createWreckage } from './wreckage';
import { LIVE, WRECKAGE } from './wreckagePlan';

const model = () => {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.5, 0.3), new THREE.MeshStandardMaterial({ color: 0x222222 })));
  return g;
};
const flush = () => new Promise((r) => setTimeout(r, 0));
// a port wing as breakup.js's pieceOf gives it
const wing = (id = 'wing-port') => ({ id, kind: 'wing', pos: [10, 0, 0], vel: [2, 0, 0], spin: [0, 1, 0], mass: 4, collider: { shape: 'cuboid', size: [4, 0.4, 3] } });

describe('createWreckage', () => {
  it('draws a piece as its model, flies it, and lets it go when it has faded', async () => {
    const parent = new THREE.Group();
    const load = vi.fn(async () => model());
    const w = createWreckage(parent, { level: 'high', load });
    await flush();
    expect(load).toHaveBeenCalledTimes(6);
    w.add(wing());
    expect(w.count).toBe(1);
    const g = parent.children[0];
    expect(g.children).toHaveLength(1);
    w.update(0.5);
    expect(g.position.x).toBeCloseTo(11, 9);
    // its torn edges glow at first, and light the scene round them
    expect(w.glows()).toHaveLength(1);
    w.update(WRECKAGE.glow);
    expect(w.glows()).toHaveLength(0);
    w.update(WRECKAGE.linger + WRECKAGE.fade);
    expect(w.count).toBe(0);
    expect(parent.children).toHaveLength(0);
    w.dispose();
  });

  it('smokes through the caller’s smoke while it burns, and keeps to the level’s cap', async () => {
    const parent = new THREE.Group();
    const smoke = { feed: vi.fn(), forget: vi.fn() };
    const w = createWreckage(parent, { level: 'low', smoke, load: async () => model() });
    await flush();
    for (let i = 0; i < LIVE.low + 3; i++) w.add(wing(`w${i}`));
    expect(w.count).toBe(LIVE.low);
    w.update(0.1);
    expect(smoke.feed).toHaveBeenCalled();
    expect(smoke.feed.mock.calls[0][3].engines).toBeLessThan(0.25); // (burning, as ./hurtLook.js's hurtOf: a bare number would read as whole)
    expect(smoke.feed.mock.calls[0][3].hull).toBe(true);
    expect(smoke.forget).toHaveBeenCalledWith('wreck:w0');
    w.dispose();
  });

  it('dresses a piece added before its model came, and takes its place from a body', async () => {
    const parent = new THREE.Group();
    let give;
    const w = createWreckage(parent, { load: (name) => (name === 'break-panel-shard' ? new Promise((r) => (give = r)) : Promise.resolve(model())) });
    w.add(wing());
    expect(parent.children[0].children).toHaveLength(0);
    give(model());
    await flush();
    expect(parent.children[0].children).toHaveLength(1);
    w.place('wing-port', [1, 2, 3], [0, 0, 0, 1]);
    w.update(1);
    expect(parent.children[0].position.toArray()).toEqual([1, 2, 3]);
    w.dispose();
  });

  it('leaves a torn root on the ship, and takes it off', async () => {
    const parent = new THREE.Group();
    const ship = new THREE.Group();
    const w = createWreckage(parent, { load: async () => model() });
    await flush();
    const part = { id: 'wing-port', kind: 'wing', box: [0.1, -0.02, -0.2, 0.5, 0.02, 0.1], break: { root: [0.1, 0, -0.05], seam: [1, 0, 0] } };
    const s = w.stub(ship, part, 10);
    expect(s.position.toArray()).toEqual([1, 0, -0.5]);
    expect(ship.children).toHaveLength(1);
    expect(w.stub(ship, { id: 'cockpit' }, 10)).toBeNull();
    w.unstub(ship);
    expect(ship.children).toHaveLength(0);
    w.dispose();
  });
});
