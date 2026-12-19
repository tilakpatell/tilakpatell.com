import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FINGERS, gripHand, onRim, outwardHull, riderArms, sleeveWeights } from './cruiserHands';
import { WHEEL } from './cruiserDetail';

const cel = () => new THREE.MeshBasicMaterial();
const M = { coat: cel(), shirt: cel(), skin: cel(), tee: cel(), mortySkin: cel() };

// how far each of a hand's points is from the axis of the bar it holds
const fromBar = (mesh, at = mesh.userData.grip, along = mesh.userData.along) => {
  const pos = mesh.geometry.attributes.position;
  const v = new THREE.Vector3();
  const out = [];
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrix).sub(at);
    out.push(v.addScaledVector(along, -v.dot(along)).length());
  }
  return out;
};

describe('the cruiser’s hands', () => {
  it('closes round the bar it is made for, never into it', () => {
    for (const r of [0.0176, 0.022]) {
      for (const side of ['l', 'r']) {
        for (const slant of [0, -0.5, 0.5]) {
          const hand = gripHand(cel(), { r, side, slant });
          const d = fromBar(hand);
          // nothing inside the bar, and the fingers on it (some points within a finger's thickness of its skin)
          expect(Math.min(...d), `${side} ${r} ${slant}`).toBeGreaterThan(r - 1e-4);
          expect(d.filter((x) => x < r + 0.004).length, `${side} ${r} ${slant}`).toBeGreaterThan(50);
          // the bar across the palm as slanted
          expect(hand.userData.along.angleTo(new THREE.Vector3(1, 0, 0))).toBeCloseTo(Math.abs(slant), 9);
        }
      }
    }
  });

  it('puts a right hand’s thumb on +x and a left’s on −x', () => {
    // (the thumb is what reaches round the back of the bar, toward the wrist)
    const thumb = (side) => {
      const hand = gripHand(cel(), { side });
      const pos = hand.geometry.attributes.position;
      const G = hand.userData.grip;
      let x = 0;
      for (let i = 0; i < pos.count; i++) if (pos.getZ(i) < G.z - 0.012 && pos.getY(i) < G.y) x += pos.getX(i);
      return x;
    };
    expect(thumb('r')).toBeGreaterThan(0);
    expect(thumb('l')).toBeLessThan(0);
  });

  it('grips a bar where it is, square to it, the arm bent to reach it', () => {
    const ship = new THREE.Group();
    const { arms, grip, meshes } = riderArms({ ship, M, eye: [-0.36, 1.42, 0.38] });
    const P = new THREE.Vector3(-0.06, 1.05, -0.2);
    const A = new THREE.Vector3(1, 0, 0);
    grip(arms.r, P, A, new THREE.Vector3(0, 1, 0.3), 0.05);
    ship.updateMatrixWorld(true);
    const h = arms.r.hand;
    // the bar's point in the hand lands on P, the hand's own x along the bar
    expect(h.userData.grip.clone().applyMatrix4(h.matrix).distanceTo(P)).toBeLessThan(1e-6);
    expect(Math.abs(new THREE.Vector3(1, 0, 0).applyQuaternion(h.quaternion).dot(A))).toBeCloseTo(1, 6);
    // its back up, not under the bar
    expect(new THREE.Vector3(0, 1, 0).applyQuaternion(h.quaternion).y).toBeGreaterThan(0);
    // and no point of the skinned hand inside the bar, wherever it's been turned to
    const hand = skinnedOn(meshes.at(-1), 5);
    expect(hand.length).toBeGreaterThan(500);
    const d = hand.map((v) => v.clone().sub(P).addScaledVector(A, -v.clone().sub(P).dot(A)).length());
    expect(Math.min(...d)).toBeGreaterThan(0.022 - 1e-4);
    // the arm's bones end to end: the upper arm its length, the forearm from
    // the elbow to the wrist, unstretched within reach
    const S = arms.r.upper.position;
    expect(S.distanceTo(arms.r.e)).toBeCloseTo(0.32, 6);
    expect(arms.r.fore.position.distanceTo(arms.r.e)).toBeLessThan(1e-9);
    expect(arms.r.e.distanceTo(h.position)).toBeCloseTo(0.3 * arms.r.fore.scale.y, 6);
    expect(arms.r.fore.scale.y).toBeCloseTo(1, 3);
  });

  it('carries the sleeve’s end to the wrist, round it, as the hand turns', () => {
    const ship = new THREE.Group();
    const { arms, aim, meshes } = riderArms({ ship, M, eye: [-0.36, 1.42, 0.38] });
    const w = new THREE.Vector3(-0.1, 1.0, -0.14);
    for (const dir of [new THREE.Vector3(0, 0, -1), new THREE.Vector3(-0.4, 0.3, -1).normalize()]) {
      aim(arms.r, w, dir);
      ship.updateMatrixWorld(true);
      // the coat's cuff (its ring bound at the wrist, on the hand's bone) round the wrist
      // (each point once: a loft's ring closes on a copy of its first)
      const end = [...new Map(skinnedOn(meshes[0], 5, (y) => Math.abs(y - 0.62) < 1e-5).map((v) => [v.toArray().map((x) => x.toFixed(6)).join(), v])).values()];
      expect(end.length).toBeGreaterThan(10);
      const mid = end.reduce((s, v) => s.add(v), new THREE.Vector3()).divideScalar(end.length);
      expect(mid.distanceTo(w)).toBeLessThan(1e-3);
      // the hand's fingers ahead of the cuff, along dir
      const tips = skinnedOn(meshes.at(-1), 5).map((v) => v.clone().sub(w).dot(dir));
      expect(Math.max(...tips)).toBeGreaterThan(0.08);
    }
  });

  it('dresses Morty in his T-shirt, his bare arms out of it to his hands', () => {
    const ship = new THREE.Group();
    const { arms, aim, meshes } = riderArms({ ship, M, eye: [-0.36, 1.42, 0.38], who: 'morty' });
    expect(meshes.map((m) => m.material)).toEqual([M.tee, M.mortySkin]);
    const w = new THREE.Vector3(-0.1, 1.0, -0.14);
    aim(arms.r, w, new THREE.Vector3(0, 0, -1));
    ship.updateMatrixWorld(true);
    // the sleeve stops short of the elbow; the skin runs from inside it to the wrist
    const sleeve = meshes[0].geometry.attributes.position;
    let longest = 0;
    for (let i = 0; i < sleeve.count; i++) longest = Math.max(longest, sleeve.getY(i));
    expect(longest).toBeLessThan(0.2);
    const skinY = [];
    const skin = meshes[1].geometry.attributes.position;
    for (let i = 0; i < skin.count; i++) if (skin.getY(i) < 0.6) skinY.push(skin.getY(i));
    expect(Math.min(...skinY)).toBeLessThan(0.12);
    // and the arm's end is at the wrist
    const end = skinnedOn(meshes[1], 5, (y) => Math.abs(y - 0.624) < 1e-5);
    const mid = [...new Map(end.map((v) => [v.toArray().map((x) => x.toFixed(6)).join(), v])).values()].reduce((s, v, _, all) => s.addScaledVector(v, 1 / all.length), new THREE.Vector3());
    expect(mid.distanceTo(w)).toBeLessThan(0.006);
  });

  it('bends the elbow so the forearm comes in along the hand, the wrist straight', () => {
    const ship = new THREE.Group();
    const { arms, grip } = riderArms({ ship, M, eye: [-0.36, 1.42, 0.38] });
    // the wheel's rim where the left hand holds it, turned either way as far
    // as it goes (the hand sliding half that along the rim), and the throttle's handle
    const wheel = new THREE.Object3D();
    wheel.position.set(-0.36, WHEEL.y, WHEEL.z);
    wheel.rotation.x = -WHEEL.lean;
    wheel.scale.setScalar(0.8);
    const cases = [];
    for (const turn of [-0.6, -0.3, 0, 0.3, 0.6]) {
      wheel.rotation.z = turn;
      const bar = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
      onRim(wheel, WHEEL.hold - turn * 0.5, ...bar);
      cases.push([arms.l, ...bar]);
    }
    cases.push([arms.r, new THREE.Vector3(0.02, 1.04, -0.2), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0.35).normalize()]);
    for (const [arm, P, A, back] of cases) {
      grip(arm, P, A, back);
      // (still holding it: the bar's point in the hand on P)
      arm.hand.updateMatrix();
      expect(arm.hand.userData.grip.clone().applyMatrix4(arm.hand.matrix).distanceTo(P)).toBeLessThan(1e-6);
      const fore = arm.w.clone().sub(arm.e).normalize();
      // (the wrist bent sideways no more than 16°, and that only at full lock)
      expect(Math.abs(fore.dot(new THREE.Vector3(1, 0, 0).applyQuaternion(arm.hand.quaternion)))).toBeLessThan(Math.sin((16 * Math.PI) / 180));
      // the elbow hanging well below the shoulder
      expect(arm.e.y).toBeLessThan(arm.upper.position.y - 0.1);
    }
  });

  it('ends the wrist inside the shirt’s cuff, so it stays in the sleeve however far the wrist bends', () => {
    // (the wrist is the hand’s own, rigid on its bone: no further back than
    // 2.8 cm, where the old one reached 5.7 cm and swung out through the coat)
    for (const side of ['l', 'r']) {
      for (const r of [0.0176, 0.022]) {
        const pos = gripHand(cel(), { r, side, slant: side === 'l' ? -0.5 : 0 }).geometry.attributes.position;
        let back = Infinity;
        for (let i = 0; i < pos.count; i++) back = Math.min(back, pos.getZ(i));
        expect(back, `${side} ${r}`).toBeGreaterThan(-0.028);
      }
    }
    // and the shirt’s cuff (on the hand’s bone too) inside the coat’s lip
    // where the cuff ends, with the wrist bent as the gun’s aim bends it (47°)
    // and further
    const ship = new THREE.Group();
    const { arms, aim, pose, meshes } = riderArms({ ship, M, eye: [-0.36, 1.42, 0.38] });
    const a = arms.r;
    const z = new THREE.Vector3();
    for (const bend of [0, 47, 55]) {
      aim(a, new THREE.Vector3(-0.08, 1.16, -0.1), new THREE.Vector3(0.02, 0.05, -1).normalize());
      const fore = a.w.clone().sub(a.e).normalize();
      z.set(0, 0, 1).applyQuaternion(a.hand.quaternion);
      const axis = new THREE.Vector3().crossVectors(fore, z).normalize();
      a.hand.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, (bend * Math.PI) / 180 - fore.angleTo(z)));
      pose(a, a.w);
      ship.updateMatrixWorld(true);
      expect(fore.angleTo(z.set(0, 0, 1).applyQuaternion(a.hand.quaternion)) * (180 / Math.PI)).toBeCloseTo(bend, 3);
      const coat = ringOf(meshes[0], 0.59);
      const shirt = ringOf(meshes[1], 0.59);
      expect(coat.length).toBeGreaterThan(10);
      expect(shirt.length).toBeGreaterThan(10);
      // (each of the shirt’s points, seen along the coat’s ring’s axis, a few millimetres inside it)
      for (const q of shirt) expect(insideRing(coat, q), `${bend}°`).toBeGreaterThan(0.003);
    }
  });

  it('colours the skin and the sleeves, darker in their folds, for Rick and for Morty', () => {
    for (const who of ['rick', 'morty']) {
      const { meshes } = riderArms({ ship: new THREE.Group(), M, eye: [-0.36, 1.42, 0.38], who });
      for (const m of meshes) {
        const { color, position } = m.geometry.attributes;
        expect(color, `${who} ${m.material === M.skin ? 'skin' : 'cloth'}`).toBeDefined();
        expect(color.count).toBe(position.count);
        const v = [...color.array];
        expect(v.every((x) => x > 0.3 && x <= 1)).toBe(true);
        // (mostly its own colour, white; darker only where it folds)
        expect(v.filter((x) => x > 0.97).length).toBeGreaterThan(v.length * 0.4);
        expect(Math.min(...v)).toBeLessThan(0.85);
        // inked from a copy whose normals are turned round, on the same points
        expect(m.userData.riderArm).toBe(true);
        expect(m.userData.hull.attributes.position).toBe(m.geometry.attributes.position);
        expect(m.userData.hull.attributes.skinIndex).toBe(m.geometry.attributes.skinIndex);
        expect(m.userData.hull.attributes.normal.getX(7)).toBe(-m.geometry.attributes.normal.getX(7));
      }
    }
    // (the hand on its own too: no geometry without its colours, every point coloured)
    const hand = gripHand(cel(), { r: 0.022 }).geometry;
    expect(hand.attributes.color.count).toBe(hand.attributes.position.count);
  });

  it('turns an ink hull’s normals round and keeps its points', () => {
    const g = new THREE.SphereGeometry(1, 6, 4);
    const h = outwardHull(g);
    expect(h.attributes.position).toBe(g.attributes.position);
    expect(h.index).toBe(g.index);
    for (let i = 0; i < g.attributes.normal.count; i++) expect(h.attributes.normal.getY(i)).toBe(-g.attributes.normal.getY(i));
  });

  it('has four fingers and a thumb, the fingers apart all the way round the bar', () => {
    expect(FINGERS).toHaveLength(4);
    for (const side of ['l', 'r']) {
      const hand = gripHand(cel(), { r: 0.022, side });
      const pos = hand.geometry.attributes.position;
      const G = hand.userData.grip;
      // (beyond the bar’s front only fingers reach: the palm ends short of
      // it and the thumb is behind it) where across the bar each point is
      const across = [];
      for (let i = 0; i < pos.count; i++) if (pos.getZ(i) > G.z + 0.022) across.push(side === 'r' ? pos.getX(i) : -pos.getX(i));
      for (const [i, f] of FINGERS.entries()) {
        expect(across.some((x) => Math.abs(x - f.t) < f.r * 0.5), `finger ${i}`).toBe(true);
        if (i === FINGERS.length - 1) continue;
        // (between each finger and the next a clear band, 2.3 mm at least, at their joints too)
        const g = FINGERS[i + 1];
        const from = g.t + g.r * 1.04;
        const to = f.t - f.r * 1.04;
        expect(to - from).toBeGreaterThan(0.0023);
        expect(across.filter((x) => x > from && x < to), `${side} ${i}`).toHaveLength(0);
      }
    }
  });

  it('hands a sleeve from bone to bone, never more or less than all of it', () => {
    expect(sleeveWeights(0)).toEqual([1, 0, 0]);
    expect(sleeveWeights(0.62)).toEqual([0, 0, 1]);
    let last = sleeveWeights(-0.1);
    for (let y = -0.1; y <= 0.65; y += 0.005) {
      const w = sleeveWeights(y);
      expect(w[0] + w[1] + w[2]).toBeCloseTo(1, 9);
      // (the upper arm's share only falls along the arm, the hand's only rises)
      expect(w[0]).toBeLessThanOrEqual(last[0] + 1e-12);
      expect(w[2]).toBeGreaterThanOrEqual(last[2] - 1e-12);
      last = w;
    }
  });
});

// a sleeve's ring, the right arm's (bones 3 to 5), as bound at `y`, where
// the bones have it now (each point once: a loft's ring closes on a copy of its first)
function ringOf(mesh, y) {
  const pos = mesh.geometry.attributes.position;
  const idx = mesh.geometry.attributes.skinIndex;
  const out = new Map();
  for (let i = 0; i < pos.count; i++) {
    if (Math.abs(pos.getY(i) - y) > 1e-5 || idx.getComponent(i, 0) < 3) continue;
    const v = mesh.getVertexPosition(i, new THREE.Vector3());
    out.set(`${Math.round(pos.getX(i) * 1e6)},${Math.round(pos.getZ(i) * 1e6)}`, v);
  }
  return [...out.values()];
}

// how far inside a ring of points (seen along its own axis) a point is: the
// least distance to its edges, negative outside
function insideRing(ring, q) {
  const c = ring.reduce((s, v) => s.add(v), new THREE.Vector3()).divideScalar(ring.length);
  // (the ring in its own order round: by angle about its axis)
  const n = new THREE.Vector3();
  for (let i = 0; i < ring.length; i++) n.add(ring[i].clone().sub(c).cross(ring[(i + 1) % ring.length].clone().sub(c)));
  const u = ring[0].clone().sub(c).normalize();
  const w = new THREE.Vector3().crossVectors(n.normalize(), u);
  const flat = (p) => {
    const d = p.clone().sub(c);
    return [d.dot(u), d.dot(w)];
  };
  const poly = ring.map(flat).sort((a, b) => Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]));
  const [x, y] = flat(q);
  let inside = false;
  let least = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    const ex = xj - xi;
    const ey = yj - yi;
    const t = Math.max(0, Math.min(1, ((x - xi) * ex + (y - yi) * ey) / (ex * ex + ey * ey || 1)));
    least = Math.min(least, Math.hypot(x - xi - t * ex, y - yi - t * ey));
  }
  return inside ? least : -least;
}

// a skinned mesh's vertices (in its parent's space, as the bones have it)
// that are all on `bone`, and as bound pass `where(y)`
function skinnedOn(mesh, bone, where = () => true) {
  const out = [];
  const pos = mesh.geometry.attributes.position;
  const idx = mesh.geometry.attributes.skinIndex;
  const wt = mesh.geometry.attributes.skinWeight;
  for (let i = 0; i < pos.count; i++) {
    let on = 0;
    for (let j = 0; j < 4; j++) if (idx.getComponent(i, j) === bone) on += wt.getComponent(i, j);
    if (on < 1 - 1e-6 || !where(pos.getY(i))) continue;
    out.push(mesh.getVertexPosition(i, new THREE.Vector3()));
  }
  return out;
}
