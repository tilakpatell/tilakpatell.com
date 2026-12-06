// ./people.js turning to look: the head, then the body, round to what it's
// asked to look at, without rolling over onto an ear; over the same
// shoulder at someone just behind; the hands kept on the desk as the body
// turns; a wave with the hand on the side it's looking to; and the body
// nudged off where the figure stands (the scene's hand-over from the one at
// the desk to the one who stands up).
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { meshyRig } from '../../lib/three/meshyRig.fixture';
import { HEAD_TURN, LOOK_MAX, TWIST, twistOf } from './motion';
import { loadPeople } from './people';

const figure = () => {
  const r = meshyRig();
  const bones = Object.values(r.bones);
  const geo = new THREE.BoxGeometry(0.4, 1.8, 0.3).translate(0, 0.9, 0);
  const n = geo.attributes.position.count;
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Array(n * 4).fill(0), 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Array(n * 4).fill(0).map((_, i) => (i % 4 ? 0 : 1)), 4));
  const mesh = new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial());
  r.model.add(mesh);
  r.model.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones));
  return r.model;
};
const SPEC = { id: 'looker', model: '/models/office/cast/looker.glb', height: 1.8 };
const loader = { loadAsync: async () => ({ scene: figure(), animations: [] }) };
const at = (p, name) => p.group.getObjectByName(name).getWorldPosition(new THREE.Vector3());
const run = (p, frames, from = 0) => {
  for (let i = 0; i < frames; i++) p.update((from + i) / 60, 1 / 60);
  p.group.updateMatrixWorld(true);
};
// a point `bearing` round from the figure's forward (+ to its left, +x), 1.5 m off its head and `up` above it
const point = (p, bearing, up = 0) => at(p, 'Head').add(new THREE.Vector3(Math.sin(bearing) * 1.5, up, Math.cos(bearing) * 1.5));
// which way the face is (radians from the figure's forward), and how far the head's rolled
const face = (p) => {
  const h = at(p, 'Head');
  const f = at(p, 'headfront').sub(h).normalize();
  const u = at(p, 'head_end').sub(h).normalize();
  return { way: Math.atan2(f.x, f.z), roll: Math.abs(Math.asin(new THREE.Vector3().crossVectors(u, f).normalize().y)) };
};

describe('people turning to look', () => {
  it('share a look between the head and the body: none of a glance, the head never past its turn', () => {
    expect(twistOf(0.4)).toBe(0);
    let last = 0;
    for (let y = 0; y <= LOOK_MAX + 1e-9; y += 0.05) {
      const tw = twistOf(y);
      expect(tw).toBeGreaterThanOrEqual(last);
      expect(tw).toBeLessThanOrEqual(TWIST);
      expect(y - tw).toBeLessThanOrEqual(HEAD_TURN + 1e-9);
      expect(twistOf(-y)).toBe(-tw);
      last = tw;
    }
  });

  it('face what they look at, further round than a head turns alone, without rolling the head over', async () => {
    const cast = await loadPeople([SPEC], null, { loader });
    for (const pose of ['sit', 'stand']) {
      for (const bearing of [0.6, 1.2, 1.65, -1.65]) {
        const p = cast.person(SPEC, { pose });
        p.group.updateMatrixWorld(true);
        p.look(point(p, bearing, 0.45));
        run(p, 120);
        const { way, roll } = face(p);
        expect(Math.abs(way - bearing), `${pose} ${bearing}`).toBeLessThan(0.2);
        expect(roll, `${pose} ${bearing}`).toBeLessThan(0.08);
      }
    }
    cast.dispose();
  });

  it('keep looking over the same shoulder as what they look at passes behind them', async () => {
    const cast = await loadPeople([SPEC], null, { loader });
    const p = cast.person(SPEC, { pose: 'sit' });
    p.group.updateMatrixWorld(true);
    p.look(point(p, 2.8));
    run(p, 90);
    expect(face(p).way).toBeGreaterThan(1.3);
    // (just across the back, to the other side)
    p.look(point(p, -2.8));
    run(p, 30, 90);
    expect(face(p).way).toBeGreaterThan(1.3);
    // and round, once it's come well round that side
    p.look(point(p, -1.2));
    run(p, 90, 120);
    expect(face(p).way).toBeLessThan(-0.9);
    cast.dispose();
  });

  it('keep their hands on the desk as the body turns, sat', async () => {
    const cast = await loadPeople([SPEC], null, { loader });
    const p = cast.person(SPEC, { pose: 'sit' });
    run(p, 30);
    const hands = ['LeftHand', 'RightHand'].map((n) => at(p, n));
    p.look(point(p, 1.65, 0.3));
    run(p, 120, 30);
    ['LeftHand', 'RightHand'].forEach((n, s) => expect(at(p, n).distanceTo(hands[s]), n).toBeLessThan(0.12));
    cast.dispose();
  });

  it('wave the hand on the side of whoever they look to', async () => {
    const cast = await loadPeople([SPEC], null, { loader });
    for (const [bearing, up, down] of [
      [1.2, 'LeftHand', 'RightHand'],
      [-1.2, 'RightHand', 'LeftHand'],
      [0, 'RightHand', 'LeftHand'],
    ]) {
      const p = cast.person(SPEC, { pose: 'sit' });
      p.group.updateMatrixWorld(true);
      p.look(point(p, bearing, 0.3));
      p.wave();
      run(p, 45);
      expect(at(p, up).y - at(p, down).y, `${bearing}`).toBeGreaterThan(0.2);
    }
    cast.dispose();
  });

  it('nudge the body off where the figure stands, and back', async () => {
    const cast = await loadPeople([SPEC], null, { loader });
    const p = cast.person(SPEC, { pose: 'stand' });
    p.group.rotation.y = Math.PI / 2; // (facing +x)
    run(p, 1);
    const hips = p.hipsAt();
    p.nudge(0.1, 0.04);
    run(p, 1, 1);
    const moved = p.hipsAt().sub(hips);
    expect(moved.x).toBeCloseTo(0.1, 2);
    expect(moved.y).toBeCloseTo(0.04, 2);
    expect(moved.z).toBeCloseTo(0, 2);
    expect(p.group.position.length()).toBe(0);
    p.nudge(0, 0);
    run(p, 1, 2);
    expect(p.hipsAt().distanceTo(hips)).toBeLessThan(1e-3);
    cast.dispose();
  });
});
