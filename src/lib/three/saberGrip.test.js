import { describe, expect, it } from 'vitest';
import * as T from 'three';
import { GRIP, gripSocket, gripWorld, handOf, poseHand } from './saberGrip';

// a right hand laid flat, palm down: the wrist at the origin, fingers out along +x, the index toward -z
function rightHand() {
  const bones = {};
  const hand = new T.Bone();
  bones.RightHand = hand;
  const fingers = { Index: -0.025, Middle: 0, Ring: 0.02, Pinky: 0.04 };
  for (const [name, z] of Object.entries(fingers)) {
    let parent = hand;
    for (let j = 1; j <= 4; j++) {
      const b = new T.Bone();
      b.position.set(j === 1 ? 0.09 : 0.03, 0, j === 1 ? z : 0);
      parent.add(b);
      bones[`RightHand${name}${j}`] = b;
      parent = b;
    }
  }
  let parent = hand;
  for (let j = 1; j <= 4; j++) {
    const b = new T.Bone();
    b.position.set(0.025, -0.01, j === 1 ? -0.035 : -0.012);
    parent.add(b);
    bones[`RightHandThumb${j}`] = b;
    parent = b;
  }
  hand.updateMatrixWorld(true);
  return bones;
}

describe('a hand on the hilt', () => {
  it('reads the hand’s frame off its bones', () => {
    const bones = rightHand();
    const h = handOf(bones, 'Right');
    expect(h.L).toBeCloseTo(0.09, 5);
    expect(h.f.x).toBeGreaterThan(0.99);
    expect(h.k.z).toBeLessThan(-0.99); // little finger to index
    expect(h.n.y).toBeLessThan(-0.99); // out of the palm, down
    expect(h.joints).toHaveLength(12);
    expect(h.thumb.length).toBeGreaterThanOrEqual(2);
    expect(handOf({}, 'Right')).toBeNull();
  });

  it('closes the fingers toward the palm', () => {
    const bones = rightHand();
    const h = handOf(bones, 'Right');
    const tip = new T.Vector3();
    bones.RightHandMiddle4.getWorldPosition(tip);
    const open = tip.y;
    poseHand(h, 1);
    bones.RightHand.updateMatrixWorld(true);
    bones.RightHandMiddle4.getWorldPosition(tip);
    expect(tip.y).toBeLessThan(open - 0.02); // curled down, toward the palm
  });

  it('holds the hilt across the palm, the blade out past the index, canted toward the fingers', () => {
    const bones = rightHand();
    const h = handOf(bones, 'Right');
    const g = gripWorld(h);
    const c = T.MathUtils.degToRad(GRIP.cant);
    expect(g.dir.z).toBeCloseTo(-Math.cos(c), 5);
    expect(g.dir.x).toBeCloseTo(Math.sin(c), 5);
    expect(g.at.x).toBeCloseTo(GRIP.along * h.L, 5);
    expect(g.at.y).toBeCloseTo(-GRIP.depth * h.L, 5);
    // turned with the hand
    bones.RightHand.rotation.y = Math.PI / 2;
    bones.RightHand.updateMatrixWorld(true);
    const t = gripWorld(h);
    expect(t.dir.x).toBeCloseTo(-Math.cos(c), 5);
  });

  it('seats the barrel flush inside the closed palm and places the emitter strictly along the barrel axis', () => {
    const bones = rightHand();
    const h = handOf(bones, 'Right');
    poseHand(h, 1);
    bones.RightHand.updateMatrixWorld(true);
    const sock = gripSocket(h, 0.135);
    // palm depth is seated within the closed fist envelope (< 0.2 * L, no floating gap)
    expect(GRIP.depth).toBeLessThanOrEqual(0.2);
    expect(GRIP.depth * h.L).toBeLessThan(0.02);
    // emitter sits strictly forward along dir by gripOffset with zero orthogonal drift
    const delta = sock.emitter.clone().sub(sock.at);
    expect(delta.length()).toBeCloseTo(0.135, 6);
    expect(delta.normalize().dot(sock.dir)).toBeCloseTo(1, 6);
  });
});
