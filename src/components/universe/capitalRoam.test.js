import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { ROAM, capsuleHit, createCapitalRoam, hpOf, sideAgainst } from './capitalRoam';

// (a flagship with a parts row, so the line can be laid by her true beam: the Mon Calamari cruiser has none yet, and does not come)
const line = { ships: [{ kind: 'hammerhead', metres: 315, guns: [[0, 0.05, -0.3], [0, 0.05, 0.3]], fire: 'rebel' }, { kind: 'nebulon', metres: 300, guns: null, fire: 'rebel' }] };
const ship = (over = {}) => ({ x: 0, y: 0, z: 0, heading: 0, speed: 0, ...over });
const settle = () => new Promise((r) => setTimeout(r, 0));
const make = (load = async () => new THREE.Group()) => {
  const fired = [];
  const bolts = { fire: vi.fn((from, to, o) => (fired.push({ from: from.clone(), to: to.clone(), o }), true)) };
  const roam = createCapitalRoam({ parent: new THREE.Group(), load, side: () => line, bolts, rand: () => 0.5 });
  return { roam, bolts, fired };
};
const fly = (roam, secs, o = {}) => {
  const out = [];
  for (let t = 0; t < secs; t += 0.1) out.push(...roam.update(0.1, { flying: true, kind: 'destroyer', ship: ship(), radius: 2, ...o }));
  return out;
};

describe('the capital ships that come for a flown capital ship', () => {
  it('sends the rebels after the Empire’s ships, and the Empire after anyone else’s', () => {
    expect(sideAgainst('destroyer')).toBe('light');
    expect(sideAgainst('moncal')).toBe('dark');
  });

  it('gives a hull hit points by its length', () => {
    expect(hpOf(1200)).toBe(72);
    expect(hpOf(10)).toBe(4);
  });

  it('meets a shot against a hull’s length, not only its middle', () => {
    const a = new THREE.Vector3(0, 0, -10), b = new THREE.Vector3(0, 0, 10);
    expect(capsuleHit(new THREE.Vector3(-5, 0, 8), new THREE.Vector3(5, 0, 8), a, b, 1)).not.toBeNull();
    expect(capsuleHit(new THREE.Vector3(-5, 0, 14), new THREE.Vector3(5, 0, 14), a, b, 1)).toBeNull();
  });

  it('brings none at first, then the side’s flagship and an escort, each its own model at its true length', async () => {
    const { roam } = make();
    expect(fly(roam, ROAM.first - 1)).toEqual([]);
    fly(roam, 2);
    await settle();
    const arrived = fly(roam, 0.1);
    expect(roam.foes.map((f) => f.kind)).toEqual(['hammerhead', 'nebulon']);
    expect(roam.foes[0].len).toBeCloseTo(315 * 0.027);
    expect(arrived.filter((e) => e.type === 'arrive').map((e) => e.kind)).toEqual(['hammerhead', 'nebulon']);
  });

  it('brings nothing built in a model’s place when the model does not load', async () => {
    const { roam } = make(async () => null);
    fly(roam, ROAM.first + 1);
    await settle();
    expect(roam.foes).toEqual([]);
  });

  it('fires on you once in range, and a bolt that finds your hull where it was led hurts', async () => {
    const { roam, fired } = make();
    fly(roam, ROAM.first + 1);
    await settle();
    fly(roam, 30);
    expect(fired.length).toBeGreaterThan(0);
    const { o } = fired[0];
    o.onHit(new THREE.Vector3(50, 0, 0)); // (wide of you: nothing)
    o.onHit(new THREE.Vector3(0.5, 0, 0)); // (on your hull)
    const ev = roam.update(0.01, { flying: true, kind: 'destroyer', ship: ship(), radius: 2 });
    expect(ev.filter((e) => e.type === 'hit')).toEqual([expect.objectContaining({ damage: ROAM.damage })]);
  });

  it('is brought down by your shots, and gone when you stop flying a capital ship', async () => {
    const { roam } = make();
    fly(roam, ROAM.first + 1);
    await settle();
    fly(roam, 0.1);
    const f = roam.foes[1];
    let last = null;
    for (let i = 0; i < hpOf(300); i++) last = roam.hit(new THREE.Vector3(f.at.x - 50, f.at.y, f.at.z), new THREE.Vector3(f.at.x + 50, f.at.y, f.at.z), 1);
    expect(last.down).toBe(true);
    expect(roam.foes.map((x) => x.kind)).toEqual(['hammerhead']);
    expect(roam.update(0.01, { flying: true, kind: 'destroyer', ship: ship(), radius: 2 }).some((e) => e.type === 'down' && e.kind === 'nebulon')).toBe(true);
    roam.update(0.1, { flying: false, ship: ship() });
    expect(roam.foes).toEqual([]);
  });

  it('lays its ships as a line by their true sizes, a kind with no parts row left out with nothing in its place', async () => {
    const fired = [];
    const roam = createCapitalRoam({ parent: new THREE.Group(), load: async () => new THREE.Group(), side: () => ({ ships: [{ kind: 'fedcruiser', metres: 1200, fire: 'rebel' }, ...line.ships] }), bolts: { fire: () => fired.push(1) }, rand: () => 0.5 });
    fly(roam, ROAM.first + 1);
    await settle();
    fly(roam, 0.1);
    const [a, b] = roam.foes;
    expect(roam.foes.map((f) => f.kind)).toEqual(['hammerhead', 'nebulon']);
    // (never nearer than their own halves and the line's gap, in map units)
    expect(Math.hypot(a.at.x - b.at.x, a.at.y - b.at.y, a.at.z - b.at.z)).toBeGreaterThan((a.len + b.len) / 4);
  });

  it('the most that come are the side’s heaviest it can lay', async () => {
    const roam = createCapitalRoam({ parent: new THREE.Group(), load: async () => new THREE.Group(), side: () => ({ ships: [{ kind: 'corvette', metres: 150 }, { kind: 'corvette', metres: 150 }, { kind: 'nebulon', metres: 300 }, { kind: 'hammerhead', metres: 315 }] }), bolts: { fire: () => {} }, rand: () => 0.5 });
    fly(roam, ROAM.first + 1);
    await settle();
    fly(roam, 0.1);
    expect(roam.foes.map((f) => f.kind)).toEqual(['hammerhead', 'nebulon']);
  });
});
