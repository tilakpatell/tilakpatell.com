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

  it('deflects 85% while shielded, drops cap by 50% per dome, takes 2.5x weak-point damage and leaves when flight ends', async () => {
    const { roam } = make();
    fly(roam, ROAM.first + 1);
    await settle();
    fly(roam, 0.1);
    const f = roam.foes[1];
    const hpBefore = f.hp;
    const deflected = roam.hit(new THREE.Vector3(f.at.x - 50, f.at.y, f.at.z), new THREE.Vector3(f.at.x + 50, f.at.y, f.at.z), 1);
    expect(deflected.shielded).toBe(true);
    expect(roam.foes[1].hp).toBeCloseTo(hpBefore - (1 - ROAM.shieldDeflect), 5);
    // destroy port dome -> shieldMax drops to 50%, destroy starboard dome -> collapses
    const d0 = f.parts.find((p) => p.id === 'port-dome');
    const d1 = f.parts.find((p) => p.id === 'starboard-dome');
    const baseMax = f.shieldMax;
    roam.hit(new THREE.Vector3(d0.at[0], d0.at[1] + 5, d0.at[2]), new THREE.Vector3(d0.at[0], d0.at[1] - 5, d0.at[2]), 100);
    expect(roam.foes[1].shieldMax).toBeCloseTo(baseMax * 0.5, 5);
    roam.hit(new THREE.Vector3(d1.at[0], d1.at[1] + 5, d1.at[2]), new THREE.Vector3(d1.at[0], d1.at[1] - 5, d1.at[2]), 100);
    expect(roam.foes[1].shieldMax).toBe(0);
    // bridge weak point takes 2.5x critical damage
    const bridge = roam.foes[1].parts.find((p) => p.id === 'bridge');
    const hpOpen = roam.foes[1].hp;
    const crit = roam.hit(new THREE.Vector3(bridge.at[0], bridge.at[1] + 5, bridge.at[2]), new THREE.Vector3(bridge.at[0], bridge.at[1] - 5, bridge.at[2]), 2);
    expect(crit).toMatchObject({ crit: true, mult: ROAM.weakMult, part: 'bridge' });
    if (!crit.down) expect(roam.foes[1].hp).toBeCloseTo(hpOpen - 2 * ROAM.weakMult, 5);
    // finish remaining hull
    let last = crit;
    for (let i = 0; i < hpOf(300) && !last?.down; i++) last = roam.hit(new THREE.Vector3(f.at.x - 50, f.at.y, f.at.z), new THREE.Vector3(f.at.x + 50, f.at.y, f.at.z), 2);
    expect(last.down).toBe(true);
    expect(roam.foes.map((x) => x.kind)).toEqual(['hammerhead']);
    expect(roam.update(0.01, { flying: true, kind: 'destroyer', ship: ship(), radius: 2 }).some((e) => e.type === 'down' && e.kind === 'nebulon')).toBe(true);
    roam.update(0.1, { flying: false, ship: ship() });
    expect(roam.foes).toEqual([]);
  });

  it('blocks port turrets from firing starboard and dorsal turrets from firing down through the keel', async () => {
    const { roamGunInArc } = await import('./capitalRoam');
    expect(roamGunInArc([-0.2, 0.05, 0], 0, [-2, 0, 0], { x: 10, y: 0, z: 0 })).toBe(false);
    expect(roamGunInArc([-0.2, 0.05, 0], 0, [-2, 0, 0], { x: -10, y: 0, z: 0 })).toBe(true);
    expect(roamGunInArc([0, 0.15, 0], 0, [0, 2, 0], { x: 0, y: -10, z: 0 })).toBe(false);
    expect(roamGunInArc([0, -0.15, 0], 0, [0, -2, 0], { x: 0, y: 10, z: 0 })).toBe(false);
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

  it('waits for prepare, aborts if flight ends before arrival and smears ships in and out with flashes', async () => {
    const parent = new THREE.Group();
    let release;
    const prepare = vi.fn(() => new Promise((r) => (release = r)));
    const roam = createCapitalRoam({ parent, load: async () => new THREE.Group(), prepare, side: () => line, bolts: { fire: () => true }, rand: () => 0.5 });
    fly(roam, ROAM.first + 1);
    await settle();
    expect(prepare).toHaveBeenCalled();
    expect(roam.foes).toEqual([]);
    // End flight before prepare finishes: arrival is aborted
    roam.update(0.1, { flying: false, ship: ship() });
    release();
    await settle();
    expect(roam.foes).toEqual([]);

    // Now let arrival complete and verify jump smear + flash on arrival and departure
    const parent2 = new THREE.Group();
    const models = [];
    const roam2 = createCapitalRoam({ parent: parent2, load: async () => { const g = new THREE.Group(); models.push(g); return g; }, prepare: async () => {}, side: () => line, bolts: { fire: () => true }, rand: () => 0.5 });
    fly(roam2, ROAM.first + 1);
    await settle();
    expect(roam2.foes).toHaveLength(2);
    const model = models[0];
    expect(model.scale.z).toBeGreaterThan(model.scale.x * 2);
    fly(roam2, 0.1);
    expect(parent2.children.some((c) => c.name === 'a jump’s flash' && c.visible)).toBe(true);
    fly(roam2, 3);
    expect(model.scale.z).toBeCloseTo(model.scale.x, 4);
    roam2.update(0.1, { flying: false, ship: ship() });
    expect(roam2.foes).toEqual([]);
    expect(model.parent).toBe(parent2);
    expect(model.scale.z).toBeGreaterThan(model.scale.x);
    for (let i = 0; i < 20; i++) roam2.update(0.1, { flying: false, ship: ship() });
    expect(model.parent).toBeNull();
  });

  it('exposes targetable hulls and subsystems, emits muzzle flashes and plays dying hulk blast chains', async () => {
    const { roam } = make();
    fly(roam, ROAM.first + 1);
    await settle();
    const ev = fly(roam, 12);
    expect(ev.some((e) => e.type === 'muzzle')).toBe(true);
    const targets = roam.targets;
    expect(targets.some((t) => t.id === roam.foes[0].id && t.capital && !t.subsystem)).toBe(true);
    expect(targets.some((t) => t.subsystem && t.part === 'port-dome')).toBe(true);
    const f = roam.foes[1];
    roam.hit(new THREE.Vector3(f.at.x - 50, f.at.y, f.at.z), new THREE.Vector3(f.at.x + 50, f.at.y, f.at.z), 5000);
    expect(roam.foes.map((x) => x.kind)).toEqual(['hammerhead']);
    const afterKill = fly(roam, 4);
    expect(afterKill.some((e) => e.type === 'down' && e.kind === 'nebulon')).toBe(true);
    expect(afterKill.some((e) => e.type === 'blast' && e.kind === 'nebulon')).toBe(true);
  });
});

