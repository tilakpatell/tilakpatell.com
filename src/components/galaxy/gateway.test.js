import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import * as textures from '../../lib/three/textures';
import { MOUTH, buildGateway, stand } from './gateway';
import { SHOWS, spinAt, surgeAt } from '../universe/portalShow';
import { MOUTH_EDGE } from './gatewayGlsl';
import { reachOf, sectionsOf } from './gateRing';
import { THROUGH } from '../universe/gateFleetPlan';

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
const seenFrom = (gate, x, y, z) => {
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(x, y, z);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld(true);
  gate.group.updateMatrixWorld(true);
  gate.update(4, camera);
  gate.group.updateMatrixWorld(true);
  return camera;
};

describe('the way into the galaxy, built', () => {
  it('hangs the galaxy’s stars and its gas round the gate, its systems among the stars with no marks of their own', () => {
    const gate = buildGateway(R);
    const points = all(gate.group, (o) => o.isPoints);
    // (one field of stars: the systems lit apart to be found are gone, the owner, 2026-12-15: "If we want to go
    // there we will see the name or open the map")
    expect(points).toHaveLength(1);
    expect(points[0].geometry.getAttribute('position').count).toBeGreaterThan(1000);
  });

  it('keeps every star clear of where the ship is taken through', () => {
    const gate = buildGateway(R);
    const [stars] = all(gate.group, (o) => o.isPoints);
    const p = stars.geometry.getAttribute('position');
    let least = Infinity;
    for (let i = 0; i < p.count; i++) least = Math.min(least, Math.hypot(p.getX(i), p.getY(i), p.getZ(i)));
    expect(least).toBeGreaterThanOrEqual(R * 1.45);
  });

  it('draws fewer stars on a small device, the same ones every time', () => {
    const count = (o) => all(buildGateway(R, o).group, (x) => x.isPoints)[0].geometry.getAttribute('position');
    expect(count({ small: true }).count).toBeLessThan(count().count);
    expect(Array.from(count().array.slice(0, 30))).toEqual(Array.from(count().array.slice(0, 30)));
  });

  it('shares the map’s station plating, even on a tablet drawing fewer stars', () => {
    const load = vi.spyOn(textures, 'loadTexture').mockResolvedValue(new THREE.Texture());
    try {
      for (const [level, size] of [['high', '4k'], ['mid', '2k']]) {
        const gate = buildGateway(R, { small: true, level });
        expect(load.mock.calls.map(([url]) => url)).toEqual(['color', 'normal', 'arm'].map((role) => `/textures/space/hull/plating-${role}-${size}.ktx2`));
        load.mockClear();
        gate.dispose();
      }
    } finally {
      load.mockRestore();
    }
  });

  it('builds the ring round the mouth in few draws: stars, gas, the field, the crackle, the hull’s two and the lights', () => {
    const gate = buildGateway(R);
    expect(all(gate.group, (o) => o.isMesh)).toHaveLength(6); // (the gas, the field, the crackle, the sections, the pylons, the lights)
    const hull = all(gate.group, (o) => o.isInstancedMesh && o.material.isMeshStandardMaterial);
    expect(hull.map((o) => o.name).sort()).toEqual(['gate-pylons', 'gate-sections']);
    expect(hull[0].material).toBe(hull[1].material); // (one hull, lit by the map's own lights)
    expect(find(gate.group, 'gate-sections').count).toBe(sectionsOf(false));
    expect(find(buildGateway(R, { small: true }).group, 'gate-sections').count).toBe(sectionsOf(true));
  });

  it('keeps the whole ring, pylons and all, inside where the ship is taken through', () => {
    for (const small of [false, true]) expect(reachOf(sectionsOf(small)) * MOUTH).toBeLessThan(THROUGH);
    // (and round the mouth: the field's edge is behind its inner rim)
    expect(MOUTH_EDGE).toBeGreaterThan(1);
  });

  it('stands a group with its front to `face` and its top up', () => {
    const g = stand(new THREE.Group(), [-1, 0, -0.2]);
    const front = new THREE.Vector3(0, 1, 0).applyQuaternion(g.quaternion);
    const top = new THREE.Vector3(0, 0, 1).applyQuaternion(g.quaternion);
    expect(front.dot(new THREE.Vector3(-1, 0, -0.2).normalize())).toBeCloseTo(1);
    expect(top.y).toBeCloseTo(1);
    // (and a face with nothing level in it still stands somewhere)
    expect(stand(new THREE.Group(), [0, 1, 0]).quaternion.length()).toBeCloseTo(1);
  });

  it('makes the mouth a solid round sheet, turned to whoever is looking', () => {
    const gate = buildGateway(R, { face: [0, 0, 1] });
    const mouth = find(gate.group, 'gate-mouth');
    expect(mouth.material.depthWrite).toBe(true); // (solid: what's behind it is behind it)
    expect(mouth.material.transparent).toBe(false);
    const wide = mouth.geometry.getAttribute('position');
    let most = 0;
    for (let i = 0; i < wide.count; i++) most = Math.max(most, Math.hypot(wide.getX(i), wide.getY(i), wide.getZ(i)));
    for (const from of [
      [400, 120, 900],
      [-900, 40, 60],
      [0, 700, -500],
    ]) {
      const camera = seenFrom(gate, ...from);
      // the sheet's own +y (the way it looks) is at the camera, wherever that is
      const looks = new THREE.Vector3(0, 1, 0).transformDirection(mouth.matrixWorld);
      expect(looks.dot(camera.position.clone().normalize())).toBeCloseTo(1, 4);
      expect(most * mouth.getWorldScale(new THREE.Vector3()).x).toBeCloseTo(R * MOUTH * MOUTH_EDGE, 3);
    }
  });

  it('keeps the mouth facing a pilot who looks to the side or rolls', () => {
    const gate = buildGateway(R);
    gate.group.position.set(300, 15, -100);
    gate.group.rotation.y = 0.7;
    const camera = seenFrom(gate, 350, 60, 90);
    camera.rotation.set(0.2, 1.2, 0.9);
    camera.updateMatrixWorld(true);
    gate.update(4, camera);
    const front = find(gate.group, 'gate-face').getWorldDirection(new THREE.Vector3());
    const toPilot = camera.position.clone().sub(gate.group.position).normalize();
    expect(front.dot(toPilot)).toBeCloseTo(1, 5);
  });

  it('draws the tunnel from where the camera stands: square on down its middle, its far end off to one side from the side', () => {
    const gate = buildGateway(R, { face: [0, 0, 1] });
    const eye = find(gate.group, 'gate-mouth').material.uniforms.uEye.value;
    seenFrom(gate, 0, 0, 900);
    expect(eye.y).toBeCloseTo(900 / (R * MOUTH), 4);
    expect(Math.hypot(eye.x, eye.z)).toBeLessThan(1e-6);
    seenFrom(gate, 700, 0, 500);
    const off = Math.hypot(eye.x, eye.z);
    expect(off).toBeGreaterThan(0.3);
    // (and from right round the side or behind, never out of the window)
    seenFrom(gate, 900, 0, -200);
    expect(Math.hypot(eye.x, eye.z)).toBeGreaterThan(off);
    expect(Math.hypot(eye.x, eye.z)).toBeLessThan(1);
  });

  it('keeps the lane out from its front clear of stars, as the camera sees it', () => {
    const gate = buildGateway(R, { face: [0, 0, 1] });
    const [stars] = all(gate.group, (o) => o.isPoints);
    const { uGate, uLane, uClear } = stars.material.uniforms;
    expect(uClear.value).toBeGreaterThanOrEqual(R * 1.45);
    // (before the first frame with a camera: nowhere)
    expect(uGate.value.z).toBeGreaterThan(1e8);
    seenFrom(gate, 0, 0, 900);
    // the gate 900 ahead of the camera, and its lane coming straight back toward it
    expect(uGate.value.z).toBeCloseTo(-900);
    expect(uLane.value.z).toBeCloseTo(1);
  });

  it('flashes when a ship comes out of it', () => {
    const gate = buildGateway(R);
    const pulse = find(gate.group, 'gate-mouth').material.uniforms.uPulse;
    gate.update(3, null);
    const calm = pulse.value;
    gate.update(3, null, 1);
    expect(pulse.value).toBeGreaterThan(calm + 1);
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

  it('plays the gate’s show: its tunnel turning all the time, and surging now and then', () => {
    const gate = buildGateway(R);
    const mouth = find(gate.group, 'gate-mouth').material.uniforms;
    const corona = find(gate.group, 'gate-crackle').material.uniforms;
    const lights = find(gate.group, 'gate-lights');
    const node = () => new THREE.Color().fromArray(lights.instanceColor.array, 0).r; // (the first light is a node)
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(0, 0, 900);
    camera.updateMatrixWorld(true);
    gate.update(0, null);
    expect(mouth.uSpin.value).toBe(spinAt(SHOWS.gate, 0));
    gate.update(4, null);
    expect(mouth.uSpin.value).toBeGreaterThan(spinAt(SHOWS.gate, 0));
    expect(corona.uSurge.value).toBe(0);
    let height = 0;
    while (surgeAt(SHOWS.gate, height) < 0.99) height += 0.01;
    // (its pulse less its breath, which goes by the clock: what is left is the surge's swell)
    const breath = (t) => 0.35 * Math.sin(t * 1.6) + 0.15 * Math.sin(t * 5.3);
    const calm = mouth.uPulse.value - breath(4);
    gate.update(4, camera);
    const resting = node();
    gate.update(height, camera);
    expect(corona.uSurge.value).toBeGreaterThan(0.99);
    expect(mouth.uSpin.value).toBeCloseTo(spinAt(SHOWS.gate, height), 6);
    expect(mouth.uPulse.value - breath(height)).toBeGreaterThan(calm + 1);
    // (and the emitters charged bright with it)
    expect(node()).toBeGreaterThan(resting * 2);
  });

  it('projects its mouth onto the screen via crossing(camera) so the crossing opens seamlessly over the 3D gate', () => {
    const gate = buildGateway(R, { face: [0, 0, 1] });
    const camera = new THREE.PerspectiveCamera(60, 16 / 9, 1, 5000);
    camera.position.set(120, -40, 800);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld(true);
    gate.update(2.5, camera);
    const cross = gate.crossing(camera);
    expect(cross.t).toBe(2.5);
    expect(cross.spin).toBeCloseTo(spinAt(SHOWS.gate, 2.5), 6);
    expect(cross.surge).toBeCloseTo(surgeAt(SHOWS.gate, 2.5), 6);
    expect(cross.frame).not.toBeNull();
    expect(cross.frame.at).toHaveLength(2);
    // Projected mouth radius matches (R * MOUTH) / (d * tan(30 deg))
    const d = camera.position.length();
    const expectedR = (R * MOUTH) / (d * Math.tan((30 * Math.PI) / 180));
    expect(Math.hypot(...cross.frame.x)).toBeCloseTo(expectedR, 2);
    expect(Math.hypot(...cross.frame.y)).toBeCloseTo(expectedR, 2);
    expect(gate.crossing(null).frame).toBeNull();
    gate.dispose();
  });
});
