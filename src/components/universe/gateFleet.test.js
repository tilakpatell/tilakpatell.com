import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildGateFleet } from './gateFleet';
import { LANES, STATIONS, THROUGH, arrivalAt, spatShipAt } from './gateFleetPlan';
import { SHOWS, sinceSurge } from './portalShow';

const R = 150;
// a ship of three parts, its nose down −z, twelve long
const model = () => {
  const root = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(6, 2, 12), new THREE.MeshStandardMaterial({ metalness: 1, roughness: 0.2 }));
  const tower = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshStandardMaterial());
  tower.position.set(0, 2, 4);
  const engines = new THREE.Mesh(new THREE.BoxGeometry(4, 1, 1), new THREE.MeshBasicMaterial());
  engines.position.set(0, 0, 6.5);
  root.add(hull, tower, engines);
  root.position.set(40, -3, 9); // (wherever the file has it)
  return root;
};
const parts = (fleet) => fleet.group.children.filter((o) => o.isInstancedMesh && o.name !== 'gate-arrivals');
const streaks = (fleet) => fleet.group.children.find((o) => o.name === 'gate-arrivals');
const placeOf = (mesh, i) => {
  const m = new THREE.Matrix4();
  mesh.getMatrixAt(i, m);
  const at = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  m.decompose(at, q, s);
  return { at, q, s, m };
};

describe('the fleet that keeps the hyperspace gate, drawn', () => {
  it('shows nothing till the model comes, then every ship as instances of its parts', () => {
    const fleet = buildGateFleet(R);
    fleet.update(1);
    expect(parts(fleet)).toHaveLength(0);
    expect(fleet.mount(model())).toBe(true);
    expect(parts(fleet)).toHaveLength(3); // (a draw a part, however many ships)
    // room for every ship, and only the ones that are there drawn
    for (const mesh of parts(fleet)) expect(mesh.instanceMatrix.count).toBe(STATIONS.length + LANES.length + 1); // (and the surge's)
    expect(fleet.mount(model())).toBe(false); // (once)
  });

  it('shows its instances only once their shaders are made, so the gate coming into view stops no frame', async () => {
    const fleet = buildGateFleet(R);
    let done;
    const asked = [];
    const warm = (root) => {
      asked.push(root);
      return new Promise((ok) => (done = ok));
    };
    expect(fleet.mount(model(), { warm })).toBe(true);
    expect(parts(fleet)).toHaveLength(0);
    expect(asked).toHaveLength(1);
    expect(asked[0].children.filter((o) => o.isInstancedMesh)).toHaveLength(4); // (its three parts and the arrivals’ light)
    fleet.update(2); // (and kept placed meanwhile)
    done();
    await new Promise((ok) => setTimeout(ok, 0));
    expect(parts(fleet)).toHaveLength(3);
    expect(streaks(fleet)).toBeTruthy();
    // a warm that fails still shows it, as it would have been
    const other = buildGateFleet(R);
    other.mount(model(), { warm: () => Promise.reject(new Error('lost')) });
    await new Promise((ok) => setTimeout(ok, 0));
    expect(parts(other)).toHaveLength(3);
  });

  it('holds its station ships where the plan has them, each its own length, clear of the way through', () => {
    const fleet = buildGateFleet(R);
    fleet.mount(model());
    fleet.update(0);
    const [hull] = parts(fleet);
    STATIONS.forEach((s, i) => {
      const { at, m } = placeOf(hull, i);
      expect(at.distanceTo(new THREE.Vector3(...s.at).multiplyScalar(R))).toBeLessThan(R * s.long * 0.1); // (the hull's middle is a little off the whole ship's)
      expect(at.length()).toBeGreaterThan(R * THROUGH);
      // the hull is the model's whole length: twelve of its units become `long` gate radii (and a little for the engines behind)
      const nose = new THREE.Vector3(0, 0, -6).applyMatrix4(m);
      const tail = new THREE.Vector3(0, 0, 6).applyMatrix4(m);
      expect(nose.distanceTo(tail)).toBeCloseTo((s.long * R * 12) / 13, 3);
      // nose toward home (the gate's +y), deck up (+z)
      expect(nose.sub(tail).normalize().y).toBeGreaterThan(0.9);
      const up = new THREE.Vector3(0, 1, 0).transformDirection(m);
      expect(up.z).toBeGreaterThan(0.99);
    });
  });

  it('brings a ship out of the mouth drawn long, and the mouth flares for it', () => {
    const fleet = buildGateFleet(R);
    fleet.mount(model());
    const [lane] = LANES;
    const first = STATIONS.length;
    // (a moment when the other lanes' ships are away: only this one is out)
    const alone = (t) => LANES.slice(1).every((l) => arrivalAt(l, t) === null) && spatShipAt(SHOWS.gate, t) === null;
    let t0 = -lane.phase;
    while (![0.05, 6].every((k) => alone(t0 + k))) t0 += lane.every;
    fleet.update(t0 + 0.05);
    expect(fleet.flash()).toBeGreaterThan(0.8);
    const [hull] = parts(fleet);
    const out = placeOf(hull, first);
    expect(out.at.length()).toBeLessThan(R * 0.5);
    expect(out.s.z / out.s.x).toBeGreaterThan(6); // (drawn out along its way)
    // its light is there with it, bright enough to bloom
    const light = new THREE.Color();
    streaks(fleet).getColorAt(0, light);
    expect(light.b).toBeGreaterThan(1.7);
    // at a cruise it is its own shape again, further out, and the mouth has settled
    fleet.update(t0 + 6);
    const cruise = placeOf(hull, first);
    expect(cruise.s.z / cruise.s.x).toBeCloseTo(1, 4);
    expect(cruise.at.length()).toBeGreaterThan(R * THROUGH);
    expect(fleet.flash()).toBe(0);
    streaks(fleet).getColorAt(0, light);
    expect(light.b).toBe(0);
    expect(hull.count).toBe(first + 1);
  });

  it('draws a ship out of the mouth only while it is there', () => {
    const fleet = buildGateFleet(R);
    fleet.mount(model());
    const [hull] = parts(fleet);
    for (let t = 0; t < 400; t += 3.7) {
      fleet.update(t);
      expect(hull.count).toBe(STATIONS.length + LANES.filter((l) => arrivalAt(l, t)).length + (spatShipAt(SHOWS.gate, t) ? 1 : 0));
    }
  });

  it('draws the ship a surge spits out as the surge ends, the mouth flaring for it, on a small device too', () => {
    for (const small of [false, true]) {
      const fleet = buildGateFleet(R, { small });
      fleet.mount(model());
      let end = 0;
      while (!Number.isFinite(sinceSurge(SHOWS.gate, end))) end += 0.01;
      const lanes = small ? LANES.slice(0, 1) : LANES;
      const others = lanes.filter((l) => arrivalAt(l, end + 0.02)).length;
      fleet.update(end + 0.02);
      expect(parts(fleet)[0].count).toBe((small ? 3 : STATIONS.length) + others + 1);
      expect(fleet.flash()).toBeGreaterThan(0.9);
    }
  });

  it('keeps fewer ships on a small device', () => {
    const fleet = buildGateFleet(R, { small: true });
    fleet.mount(model());
    expect(parts(fleet)[0].instanceMatrix.count).toBeLessThan(STATIONS.length + LANES.length + 1);
    expect(parts(fleet)[0].instanceMatrix.count).toBeGreaterThanOrEqual(4);
  });

  it('lights its hulls as the map lights every model: no mirror metal', () => {
    const fleet = buildGateFleet(R);
    fleet.mount(model());
    const [hull] = parts(fleet);
    expect(hull.material.metalness).toBe(0);
    expect(hull.material.roughness).toBeGreaterThanOrEqual(0.75);
    expect(hull.material.emissive.b).toBeGreaterThan(0); // (and the mouth's light on its dark side)
  });

  it('lets its instances go, and leaves the model’s own geometry to whoever loaded it', () => {
    const fleet = buildGateFleet(R);
    fleet.mount(model());
    const [hull] = parts(fleet);
    let gone = 0;
    let geo = 0;
    hull.addEventListener('dispose', () => gone++);
    hull.geometry.addEventListener('dispose', () => geo++);
    fleet.dispose();
    expect(gone).toBe(1);
    expect(geo).toBe(0);
    expect(parts(fleet)).toHaveLength(0);
  });
});

describe('the full Destroyers near the gate', () => {
  const look = (fleet, at, back) => {
    const eye = new THREE.PerspectiveCamera(65, 1.7, 1, 50000);
    const centre = fleet.group.localToWorld(new THREE.Vector3(...at).multiplyScalar(R));
    eye.position.copy(fleet.group.localToWorld(new THREE.Vector3(at[0], at[1] + back, at[2]).multiplyScalar(R)));
    eye.lookAt(centre);
    eye.updateMatrixWorld(true);
    return eye;
  };
  const visible = (fleet) => fleet.group.children.filter((o) => o.name === 'gate-master' && o.visible);

  it('keeps the flagship on its station as it switches to the master and back', () => {
    const fleet = buildGateFleet(R);
    fleet.group.rotation.set(0.4, -0.24, 1.2);
    fleet.group.position.set(237, -193, 412);
    fleet.mount(model());
    const [hull] = parts(fleet);
    const count = hull.count;
    const before = placeOf(hull, 0).m;
    const master = model();
    const instances = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial(), 3);
    master.add(instances);
    expect(fleet.mountMaster(master)).toBe(true);
    expect(fleet.mountMaster(model())).toBe(false);
    const camera = look(fleet, STATIONS[0].at, 2);
    fleet.update(0, camera);
    const near = visible(fleet);
    expect(near.length).toBeGreaterThan(0);
    expect(near.length).toBeLessThanOrEqual(2);
    expect(hull.count + near.length).toBe(count);
    const face = near[0].getObjectByProperty('isMesh', true);
    face.updateWorldMatrix(true, false);
    const relative = fleet.group.matrixWorld.clone().invert().multiply(face.matrixWorld);
    for (let i = 0; i < 16; i++) expect(relative.elements[i]).toBeCloseTo(before.elements[i], 4);
    expect(near[0].getObjectByProperty('isInstancedMesh', true).count).toBe(3);
    fleet.update(0, look(fleet, STATIONS[0].at, 75));
    expect(visible(fleet)).toHaveLength(0);
    expect(hull.count).toBe(count);
    fleet.update(0, camera);
    expect(visible(fleet)[0]).toBe(near[0]);
    fleet.dispose();
    expect(visible(fleet)).toHaveLength(0);
  });

  it('keeps the distant ships until the shared master finishes warming', async () => {
    const fleet = buildGateFleet(R, { small: true });
    let ready;
    const camera = look(fleet, STATIONS[0].at, 4);
    fleet.mountMaster(model(), { warm: () => new Promise((resolve) => { ready = resolve; }) });
    fleet.mount(model());
    const [hull] = parts(fleet);
    const count = hull.count;
    fleet.update(0, camera);
    expect(visible(fleet)).toHaveLength(0);
    expect(hull.count).toBe(count);
    ready();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fleet.update(0, camera);
    expect(visible(fleet)).toHaveLength(1);
    expect(hull.count).toBe(count - 1);
    fleet.dispose();
  });
});
