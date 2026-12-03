import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { buildGateway } from './gateway';
import { COLLIMATOR, GAP, MOUTH, RING, THROUGH, shellOf } from './gatewayPlan';

// (a canvas to paint the frame's light, ports and running lights on, in node: the test only needs it to take the calls)
beforeAll(() => {
  const g = { fillRect() {}, createLinearGradient: () => ({ addColorStop() {} }) };
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => g }) });
});
afterAll(() => vi.unstubAllGlobals());

const R = 150;
const find = (root, name) => {
  let hit = null;
  root.traverse((o) => (hit ??= o.name === name ? o : null));
  return hit;
};
const all = (root, test) => {
  const out = [];
  root.traverse((o) => test(o) && out.push(o));
  return out;
};

describe('the way into the galaxy, built', () => {
  it('hangs the galaxy’s stars, its gas and its systems round the gate', () => {
    const gate = buildGateway(R);
    const points = all(gate.group, (o) => o.isPoints);
    expect(points).toHaveLength(2); // (the stars, and the systems' marks)
    expect(points[0].geometry.getAttribute('position').count).toBeGreaterThan(points[1].geometry.getAttribute('position').count);
  });

  it('keeps every star clear of the frame', () => {
    const gate = buildGateway(R);
    const [stars] = all(gate.group, (o) => o.isPoints);
    const p = stars.geometry.getAttribute('position');
    let least = Infinity;
    for (let i = 0; i < p.count; i++) least = Math.min(least, Math.hypot(p.getX(i), p.getY(i), p.getZ(i)));
    expect(least).toBeGreaterThanOrEqual(R * shellOf()[1]);
  });

  it('draws fewer stars on a small device, the same ones every time', () => {
    const count = (o) => all(buildGateway(R, o).group, (x) => x.isPoints)[0].geometry.getAttribute('position');
    expect(count({ small: true }).count).toBeLessThan(count().count);
    expect(Array.from(count().array.slice(0, 30))).toEqual(Array.from(count().array.slice(0, 30)));
  });

  it('builds the station inside where the ship is taken through, and outside the mouth', () => {
    const gate = buildGateway(R);
    const frame = find(gate.group, 'gate-frame');
    expect(frame.scale.x).toBe(R);
    gate.group.updateMatrixWorld(true);
    let far = 0;
    let near = Infinity;
    const v = new THREE.Vector3();
    for (const mesh of all(frame, (o) => o.isMesh)) {
      const p = mesh.geometry.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const d = v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld).length();
        far = Math.max(far, d);
        near = Math.min(near, d);
      }
    }
    expect(far).toBeGreaterThan(R * RING.outer);
    expect(far).toBeLessThan(R * THROUGH);
    expect(near).toBeGreaterThan(R * MOUTH);
    expect(near).toBeLessThan(R * RING.inner);
  });

  it('leaves the unfinished stretch unplated: no skin of the ring crosses it', () => {
    const gate = buildGateway(R);
    const frame = find(gate.group, 'gate-frame');
    // the skin is the frame's first mesh; its points' angles round the axis keep out of the gap
    const skin = frame.children.find((o) => o.isMesh);
    const p = skin.geometry.getAttribute('position');
    const TAU = Math.PI * 2;
    for (let i = 0; i < p.count; i++) {
      const a = (Math.atan2(p.getZ(i), p.getX(i)) + TAU) % TAU;
      expect(a > GAP.from + 1e-4 && a < GAP.to - 1e-4).toBe(false);
    }
  });

  it('stands the station with its front to `face` and its tower up', () => {
    const gate = buildGateway(R, { face: [-1, 0, -0.2] });
    const frame = find(gate.group, 'gate-frame');
    const front = new THREE.Vector3(0, 1, 0).applyQuaternion(frame.quaternion);
    const top = new THREE.Vector3(0, 0, 1).applyQuaternion(frame.quaternion);
    expect(front.dot(new THREE.Vector3(-1, 0, -0.2).normalize())).toBeGreaterThan(0.9);
    expect(top.y).toBeGreaterThan(0.95);
    expect(Math.abs(front.dot(top))).toBeLessThan(1e-6);
  });

  it('turns only the ring inside, on the station’s own axis', () => {
    const gate = buildGateway(R);
    const turning = find(gate.group, 'gate-collimator');
    const frame = find(gate.group, 'gate-frame');
    const stood = frame.quaternion.clone();
    gate.update(0, null);
    expect(turning.rotation.toArray().slice(0, 3)).toEqual([0, 0, 0]);
    gate.update(10, null);
    expect(turning.rotation.x).toBe(0);
    expect(turning.rotation.y).not.toBe(0);
    expect(turning.rotation.z).toBe(0);
    expect(frame.quaternion.equals(stood)).toBe(true);
  });

  it('plates the frame with the hull it’s handed', () => {
    const asked = [];
    const hull = (colour, o) => (asked.push([colour, o.repeat]), new THREE.MeshStandardMaterial({ color: colour }));
    const gate = buildGateway(R, { hull });
    expect(asked.length).toBeGreaterThanOrEqual(2);
    const lit = all(gate.group, (o) => o.isMesh && o.material.isMeshStandardMaterial);
    expect(lit.length).toBeGreaterThan(0);
  });

  it('makes the mouth a solid sheet across the ring, drawn from where the camera stands, and turns only its light to it', () => {
    const gate = buildGateway(R, { face: [0, 0, 1] });
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(400, 120, 900);
    camera.rotation.set(-0.2, 0.5, 0.1);
    camera.updateMatrixWorld(true);
    gate.group.updateMatrixWorld(true);
    gate.update(4, camera);
    gate.group.updateMatrixWorld(true);
    const mouth = find(gate.group, 'gate-mouth');
    const frame = find(gate.group, 'gate-frame');
    expect(mouth.material.depthWrite).toBe(true); // (solid: what's behind it is behind it)
    expect(mouth.material.transparent).toBe(false);
    // in the ring's own plane, and no wider than the ring that turns about it
    const q = new THREE.Quaternion();
    expect(mouth.getWorldQuaternion(q).angleTo(frame.getWorldQuaternion(new THREE.Quaternion()))).toBeCloseTo(0, 5);
    const p = mouth.geometry.getAttribute('position');
    let wide = 0;
    for (let i = 0; i < p.count; i++) {
      expect(Math.abs(p.getY(i))).toBeLessThan(1e-6);
      wide = Math.max(wide, Math.hypot(p.getX(i), p.getZ(i)) * mouth.getWorldScale(new THREE.Vector3()).x);
    }
    expect(wide).toBeGreaterThan(R * MOUTH);
    expect(wide).toBeLessThanOrEqual(R * (COLLIMATOR.radius - COLLIMATOR.wide / 2) + 1e-6);
    // where the tunnel is seen from, in the sheet's own radii: the camera's distance off in front of it, and to one side by less than the window's width
    const eye = mouth.material.uniforms.uEye.value;
    expect(eye.y).toBeCloseTo(camera.position.length() / (R * MOUTH), 4);
    expect(Math.hypot(eye.x, eye.z)).toBeGreaterThan(0.05);
    expect(Math.hypot(eye.x, eye.z)).toBeLessThan(1);
    const light = all(gate.group, (o) => o.isMesh && o.material.uniforms?.uFace)[0];
    expect(light.getWorldQuaternion(new THREE.Quaternion()).angleTo(camera.quaternion)).toBeCloseTo(0, 5);
    const square = light.material.uniforms.uFace.value;
    // edge on, it throws far less your way
    camera.position.set(900, 0, 0);
    camera.updateMatrixWorld(true);
    gate.update(4, camera);
    expect(light.material.uniforms.uFace.value).toBeLessThan(square);
    expect(frame.getWorldQuaternion(new THREE.Quaternion()).angleTo(camera.quaternion)).toBeGreaterThan(0.1);
  });

  it('keeps the lane out from the station’s front clear of stars, as the camera sees it', () => {
    const gate = buildGateway(R, { face: [0, 0, 1] });
    const [stars, marks] = all(gate.group, (o) => o.isPoints);
    const { uGate, uLane, uClear } = stars.material.uniforms;
    expect(marks.material.uniforms.uLane).toBe(uLane); // (the systems' marks keep the same lane)
    expect(uClear.value).toBeGreaterThanOrEqual(R * shellOf()[1]);
    // (before the first frame with a camera: nowhere)
    expect(uGate.value.z).toBeGreaterThan(1e8);
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(0, 0, 900);
    camera.updateMatrixWorld(true);
    gate.group.updateMatrixWorld(true);
    gate.update(1, camera);
    // the gate 900 ahead of the camera, and its lane coming back toward it (the station cants a little off square)
    expect(uGate.value.z).toBeCloseTo(-900);
    expect(uLane.value.z).toBeGreaterThan(0.9);
    expect(uLane.value.length()).toBeCloseTo(1);
  });

  it('paints the mouth’s light on the ring, and lights each block as the plate it stands on', () => {
    const gate = buildGateway(R);
    const frame = find(gate.group, 'gate-frame');
    const skin = frame.children[0];
    expect(skin.material.emissiveMap).toBeTruthy();
    // (the light is the whole outline, once, up the texture)
    expect(skin.material.emissiveMap.repeat.y).toBeLessThan(1);
    const works = all(frame, (o) => o.isMesh && o.material.emissiveMap?.channel === 1);
    expect(works).toHaveLength(1);
    const uv1 = works[0].geometry.getAttribute('uv1');
    expect(uv1.count).toBe(works[0].geometry.getAttribute('position').count);
    // every corner of a block has the one place on the light: its first triangle's three agree
    expect([uv1.getX(1), uv1.getY(1), uv1.getX(2), uv1.getY(2)]).toEqual([uv1.getX(0), uv1.getY(0), uv1.getX(0), uv1.getY(0)]);
  });

  it('lets go of everything it made', () => {
    const gate = buildGateway(R);
    const mats = new Set(all(gate.group, (o) => o.material).map((o) => o.material));
    const geos = new Set(all(gate.group, (o) => o.geometry).map((o) => o.geometry));
    let gone = 0;
    for (const x of [...mats, ...geos]) x.addEventListener('dispose', () => gone++);
    gate.dispose();
    expect(gone).toBe(mats.size + geos.size);
  });
});
