// What the worlds hold round them is met, not flown through (heldSolids.js):
// the models on their orbits once they're in, what the builders make (the
// One Ring, Michael's mug, Invincible's broken moon and its pieces), each a
// ball where it's drawn; and Invincible's debris ring is a rock field, its
// rocks standing still in the ring's own frame (rockHits.js's worldRing).
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

let buildPlanet, orbitSolids, byId, UNIVERSES, POSITIONS, SOLIDS, spawn, step, rockGrid, sweep, worldRing;
beforeAll(async () => {
  // (the builders paint on canvases: a canvas that takes every call and draws nothing)
  const gradient = { addColorStop() {} };
  const canvas = { width: 0, height: 0, getContext: () => new Proxy({}, { get: (_, k) => (k === 'canvas' ? canvas : () => gradient), set: () => true }) };
  vi.stubGlobal('document', { createElement: () => canvas });
  ({ buildPlanet, orbitSolids } = await import('./planets'));
  ({ byId, UNIVERSES } = await import('./universes'));
  ({ POSITIONS } = await import('./layout'));
  ({ SOLIDS, spawn, step } = await import('./ship'));
  ({ rockGrid, sweep, worldRing } = await import('./rockHits'));
});
afterAll(() => vi.unstubAllGlobals());

const camera = new THREE.PerspectiveCamera();
const world = (id) => {
  const p = buildPlanet(byId(id), {}, { sun: [0, 0, 1], tier: 'low' });
  p.group.position.set(...POSITIONS[id]);
  p.group.updateMatrixWorld(true);
  return p;
};
const from = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('what a world holds round it', () => {
  it('is solid round every fandom world that holds something, the travel and Potter worlds holding nothing', () => {
    const none = UNIVERSES.filter((u) => u.kind !== 'core' && !world(u.id).solids).map((u) => u.id);
    expect(none.sort()).toEqual(['potter', 'travel']);
  });

  it('puts each of the broken moon and its pieces where it is drawn, and moves them with it', () => {
    const p = world('invincible');
    const balls = (t) => {
      p.update(t, camera);
      p.group.updateMatrixWorld(true);
      return p.solids([]);
    };
    const a = balls(0);
    expect(a).toHaveLength(7); // (the moon and its six pieces)
    // the moon's ball where its mesh is, on the map, as wide as it
    let moon = null;
    p.group.traverse((o) => (o.geometry?.type === 'IcosahedronGeometry' && o.parent?.parent?.parent?.parent === p.group ? (moon = o) : null));
    expect(from(a[0].at, moon.getWorldPosition(new THREE.Vector3()).toArray())).toBeLessThan(1e-6);
    // (its furthest from its middle: pocked a little over its radius)
    const gp = moon.geometry.attributes.position;
    let most = 0;
    for (let i = 0; i < gp.count; i++) most = Math.max(most, Math.hypot(gp.getX(i), gp.getY(i), gp.getZ(i)));
    expect(a[0].r / most).toBeGreaterThan(0.95);
    expect(a[0].r / most).toBeLessThanOrEqual(1);
    const b = balls(20);
    expect(from(a[0].at, b[0].at)).toBeGreaterThan(p.radius * 0.5); // (it goes round)
    for (const ball of b) {
      expect(ball.r).toBeGreaterThan(0);
      expect(ball.reach).toBe(ball.r * 2);
      // out past the world's air, where it goes round
      expect(from(ball.at, POSITIONS.invincible)).toBeGreaterThan(p.radius * 1.5);
    }
  });

  it('counts a slot’s model only once it is in, a ball half its size across where its orbit has it', () => {
    const p = world('marvel');
    p.update(0, camera);
    const before = p.solids([]).length;
    // (a stand-in for the gauntlet: a box twice as long as it is wide)
    const model = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 1), new THREE.MeshBasicMaterial());
    expect(p.mount(model)).toBe(true);
    p.update(5, camera);
    p.group.updateMatrixWorld(true);
    const after = p.solids([]);
    expect(after).toHaveLength(before + 1);
    const gauntlet = after.find((b) => !b.id.startsWith('stone:'));
    expect(gauntlet.r).toBeCloseTo(p.radius * 0.62 * 0.5, 6);
    // where the model is drawn: its fitted box's middle on the map, the box as long as the slot
    const drawn = new THREE.Box3().setFromObject(model);
    expect(from(gauntlet.at, drawn.getCenter(new THREE.Vector3()).toArray())).toBeLessThan(1e-6);
    // (its longest side, 2 in its own frame, as the slot is long: the ball's across)
    expect(2 * model.getWorldScale(new THREE.Vector3()).x).toBeCloseTo(gauntlet.r * 2, 6);
    // and it goes round with the orbit
    p.update(25, camera);
    p.group.updateMatrixWorld(true);
    const later = p.solids([]).find((b) => !b.id.startsWith('stone:'));
    expect(from(gauntlet.at, later.at)).toBeGreaterThan(p.radius * 0.5);
    expect(from(later.at, POSITIONS.marvel)).toBeCloseTo(p.radius * 1.55, 3);
  });

  it('hands them to the step only near the world', () => {
    const p = world('office');
    p.update(0, camera);
    const [x, y, z] = POSITIONS.office;
    expect(orbitSolids([p], { x: x + p.radius * 2, y, z }, [])).toHaveLength(1); // (Michael's mug)
    expect(orbitSolids([p], { x: x + p.radius * 4, y, z }, [])).toHaveLength(0);
  });

  it('stops a ship flown at the broken moon, flat out: it meets it, never goes through it', () => {
    const p = world('invincible');
    p.update(0, camera);
    p.group.updateMatrixWorld(true);
    const moon = p.solids([])[0];
    const [mx, my, mz] = moon.at;
    // from 30 off along z, nose at it (heading 0 flies along −z), at the boost
    let s = { ...spawn(null), x: mx, y: my, z: mz + moon.r + 30, heading: 0, pitch: 0, speed: 12 };
    const events = [];
    for (let i = 0; i < 6 * 60; i++) {
      const r = step(s, { throttle: 1, boost: true }, 1 / 60, [...SOLIDS, moon]);
      s = r.ship;
      events.push(...r.events);
      expect(from([s.x, s.y, s.z], moon.at)).toBeGreaterThanOrEqual(moon.r);
    }
    expect(events.some((e) => (e.type === 'crash' || e.type === 'bump') && e.id === moon.id)).toBe(true);
  });
});

describe('Invincible’s debris ring, a rock field', () => {
  const ringOf = () => {
    const p = world('invincible');
    const ring = p.rockRing;
    // its rocks as the mesh draws them: the instanced mesh in the tilted group
    const mesh = p.group.children.flatMap((c) => c.children).find((c) => c.isInstancedMesh && c.count === ring.rocks.length);
    return { p, ring, mesh, frame: worldRing(ring, POSITIONS.invincible) };
  };

  it('brings a point into the ring’s frame and back out unchanged', () => {
    const { frame } = ringOf();
    const at = { x: POSITIONS.invincible[0] + 40, y: POSITIONS.invincible[1] - 12, z: POSITIONS.invincible[2] + 95 };
    for (const t of [0, 7.5, 300]) {
      const back = frame.back(frame.local(at, t), t);
      expect(back.x).toBeCloseTo(at.x, 6);
      expect(back.y).toBeCloseTo(at.y, 6);
      expect(back.z).toBeCloseTo(at.z, 6);
    }
  });

  it('has every rock where the ring draws it, as it turns', () => {
    const { p, ring, mesh, frame } = ringOf();
    expect(mesh).toBeTruthy();
    const m = new THREE.Matrix4();
    const v = new THREE.Vector3();
    for (const t of [0, 13, 90]) {
      p.update(t, camera);
      p.group.updateMatrixWorld(true);
      ring.rocks.forEach((o, i) => {
        mesh.getMatrixAt(i, m);
        v.setFromMatrixPosition(m).applyMatrix4(mesh.matrixWorld);
        const want = frame.back(o, t);
        expect(Math.hypot(v.x - want.x, v.y - want.y, v.z - want.z), `rock ${i} at ${t}`).toBeLessThan(1e-3);
      });
    }
  });

  it('follows its world round its star: the frame reads where the world is now', () => {
    const { p, ring, mesh } = ringOf();
    const frame = worldRing(ring, p.group.position); // (as the scene makes it)
    const m = new THREE.Matrix4();
    const v = new THREE.Vector3();
    const was = p.group.position.clone();
    try {
      p.group.position.add(new THREE.Vector3(500, 0, -300));
      p.update(20, camera);
      p.group.updateMatrixWorld(true);
      ring.rocks.forEach((o, i) => {
        mesh.getMatrixAt(i, m);
        v.setFromMatrixPosition(m).applyMatrix4(mesh.matrixWorld);
        const want = frame.back(o, 20);
        expect(Math.hypot(v.x - want.x, v.y - want.y, v.z - want.z), `rock ${i}`).toBeLessThan(1e-3);
      });
    } finally {
      p.group.position.copy(was);
      p.group.updateMatrixWorld(true);
    }
  });

  it('meets a ship flown through a rock, and lets a smashed one go and come back', () => {
    const { p, ring, mesh, frame } = ringOf();
    const grid = rockGrid(ring.rocks, 20);
    const t = 42;
    // the biggest rock, and a way straight through where it is now
    const i = ring.rocks.reduce((b, o, k) => (o.r > ring.rocks[b].r ? k : b), 0);
    const at = frame.back(ring.rocks[i], t);
    const a = { x: at.x - 10, y: at.y, z: at.z };
    const b = { x: at.x + 10, y: at.y, z: at.z };
    expect(frame.near(a, b)).toBe(true);
    const hit = sweep(grid, frame.local(a, t), frame.local(b, t), 0.15);
    expect(hit?.i).toBe(i);
    // a way well clear of the ring isn't swept at all
    const far = { x: POSITIONS.invincible[0] + p.radius * 3, y: POSITIONS.invincible[1], z: POSITIONS.invincible[2] };
    expect(frame.near(far, { ...far, z: far.z + 10 })).toBe(false);
    // smashed: drawn at nothing till it's back
    const m = new THREE.Matrix4();
    ring.hide(i);
    p.update(t, camera);
    mesh.getMatrixAt(i, m);
    expect(new THREE.Vector3().setFromMatrixScale(m).length()).toBe(0);
    ring.show(i);
    p.update(t, camera);
    mesh.getMatrixAt(i, m);
    expect(new THREE.Vector3().setFromMatrixScale(m).length()).toBeGreaterThan(0);
  });

  it('keeps its rocks about the belt’s size, bigger than the ship', () => {
    const { ring } = ringOf();
    const radii = ring.rocks.map((o) => o.r).sort((a, b) => a - b);
    expect(radii[0]).toBeGreaterThan(0.3); // (ROCK_HIT.breaks: every one glanced off, at the boost or under, as the belt's are)
    expect(radii[Math.floor(radii.length / 2)]).toBeGreaterThan(0.6);
  });
});
