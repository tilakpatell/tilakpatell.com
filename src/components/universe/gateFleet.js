// The fleet that keeps the hyperspace gate, drawn (gateFleetPlan.js has its
// numbers): Star Destroyers on station round the mouth, and ones dropping
// out of hyperspace down their lanes and away again, and one more each time
// the gate surges, spat out as the surge ends (gateFleetPlan.js's SPAT, by
// the gate's show, portalShow.js's SHOWS.gate, on the clock it is given:
// the same one the gate's draw plays its surges by, planets.js). Every ship is the one
// model (the site owner's Star Destroyer, handed over by planets.js when it
// has loaded; nothing shows till then), and the whole fleet is drawn as
// instances of its parts: as many draws as the model has parts, however
// many ships, and one more for the light they come out as.
//
// buildGateFleet(r, { small }) → { group, mount(model, { warm }), update(t), flash(), dispose() }
// r: the gate's radius. The group is in the gate's own frame (+y its front,
// +z up): whoever hangs it stands it as the gate stands (planets.js, with
// the gate's own `stand`). flash(): how much the mouth flares for a ship
// coming out this moment, 0 … 1. warm(root) → a promise: the instanced
// parts' shaders made before they're shown. The model comes warmed as plain
// meshes, and drawn as instances each part is another shader: made on the
// frame the gate first came into view, three of them stopped it for 133 ms.

import * as THREE from 'three';
import { LANES, SPAT, STATIONS, arrivalAt, headingOf, spatShipAt } from './gateFleetPlan';
import { SHOWS } from './portalShow';

const UP = new THREE.Vector3(0, 0, 1); // (the gate's frame: +z is up)

export function buildGateFleet(r, { small = false } = {}) {
  const group = new THREE.Group();
  group.name = 'gate-fleet';
  // (a small device keeps the flagship, its two flankers, one lane and the surge's ship)
  const stations = small ? STATIONS.slice(0, 3) : STATIONS;
  const lanes = [...(small ? LANES.slice(0, 1) : LANES), SPAT];
  const count = stations.length + lanes.length;
  const parts = []; // each: { mesh, base }: an instanced part of the model, and where it sits in a ship one unit long
  let flare = 0;
  // the light a ship comes out of hyperspace as: a spindle down its lane, there for a breath (one more draw, all lanes)
  const made = [];
  const own = (x) => (made.push(x), x);
  const streaks = new THREE.InstancedMesh(own(new THREE.OctahedronGeometry(0.5, 1)), own(new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })), lanes.length);
  streaks.name = 'gate-arrivals';
  streaks.frustumCulled = false;
  const lit = new THREE.Color();

  // a ship's place: its middle, the way its nose points, its length, and how
  // many lengths long it is drawn. (The model's nose is −z.)
  const x = new THREE.Vector3();
  const y = new THREE.Vector3();
  const z = new THREE.Vector3();
  const ship = new THREE.Matrix4();
  const size = new THREE.Matrix4();
  const m = new THREE.Matrix4();
  const place = (at, dir, long, stretch = 1) => {
    z.set(-dir[0], -dir[1], -dir[2]).normalize();
    x.crossVectors(UP, z).normalize();
    y.crossVectors(z, x);
    ship.makeBasis(x, y, z).setPosition(at[0] * r, at[1] * r, at[2] * r);
    return ship.multiply(size.makeScale(long * r, long * r, long * r * stretch));
  };
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  const put = (i, matrix) => {
    for (const { mesh, base } of parts) mesh.setMatrixAt(i, m.multiplyMatrices(matrix, base));
  };

  const at = [0, 0, 0];
  return {
    group,
    // the model, once: each of its meshes becomes one instanced part, every ship an instance of it
    mount(model, { warm = null } = {}) {
      if (parts.length || !model) return false;
      // (made off to the side, and into the group once their shaders are)
      const staged = new THREE.Group();
      model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model);
      const dims = box.getSize(new THREE.Vector3());
      const mid = box.getCenter(new THREE.Vector3());
      // (centred on its own middle, its longest side one unit)
      const fit = new THREE.Matrix4().makeScale(...new THREE.Vector3().setScalar(1 / Math.max(dims.x, dims.y, dims.z, 1e-6)).toArray()).multiply(new THREE.Matrix4().makeTranslation(-mid.x, -mid.y, -mid.z));
      model.traverse((o) => {
        if (!o.isMesh) return;
        // (lit as the map lights every model, kit.js's `fit`: no mirror metal under one far sun)
        // and its dark side lifted a little, blue: the mouth's light on it, this far from any sun (its lit windows stay as they are)
        for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
          if ('metalness' in mat) mat.metalness = 0;
          if ('roughness' in mat) mat.roughness = Math.max(mat.roughness ?? 1, 0.75);
          if (mat.emissive && !mat.emissiveMap) mat.emissive.setRGB(0.045, 0.065, 0.12);
        }
        const mesh = new THREE.InstancedMesh(o.geometry, o.material, count);
        mesh.frustumCulled = false; // (its instances stand all round the gate: the part's own bounds say nothing)
        parts.push({ mesh, base: fit.clone().multiply(o.matrixWorld) });
        staged.add(mesh);
      });
      staged.add(streaks);
      this.update(0);
      const show = () => {
        if (!parts.length) return; // (let go meanwhile)
        group.add(...staged.children);
      };
      let warmed = null;
      try {
        warmed = warm ? Promise.resolve(warm(staged)) : null;
      } catch {
        warmed = null; // (shown as it was: made on the frame it's first drawn)
      }
      if (warmed) warmed.catch(() => {}).then(show);
      else show();
      return true;
    },
    update(t) {
      flare = 0;
      const arrivals = lanes.map((lane) => (lane === SPAT ? spatShipAt(SHOWS.gate, t) : arrivalAt(lane, t)));
      for (const a of arrivals) flare = Math.max(flare, a?.flash ?? 0);
      if (!parts.length) return;
      stations.forEach((s, i) => {
        // (holding station: a slow rise and fall, each in its own time)
        at[0] = s.at[0];
        at[1] = s.at[1];
        at[2] = s.at[2] + 0.012 * Math.sin(t * 0.21 + i * 1.9);
        put(i, place(at, headingOf(s.yaw), s.long));
      });
      // (the ships out of the mouth are drawn only while they are there: the ones on station first, then those)
      let n = stations.length;
      arrivals.forEach((a, i) => {
        if (a) put(n++, place(a.at, a.dir, lanes[i].long, a.stretch));
        // (its light: as long as the ship is drawn, a little wider, and gone as it comes to its own length; over the bloom's threshold while it lasts)
        const on = a && a.flash > 0.002;
        streaks.setMatrixAt(i, on ? place(a.at, a.dir, lanes[i].long * 0.07, a.stretch * 18) : hidden);
        streaks.setColorAt(i, lit.setRGB(0.9, 1.3, 2.8).multiplyScalar(on ? a.flash : 0));
      });
      streaks.instanceMatrix.needsUpdate = true;
      streaks.instanceColor.needsUpdate = true;
      for (const { mesh } of parts) {
        mesh.count = n;
        mesh.instanceMatrix.needsUpdate = true;
      }
    },
    flash: () => flare,
    dispose() {
      // (the model's geometry and materials are the loader's to let go of: only the instances' own buffers are ours)
      for (const { mesh } of parts) {
        mesh.removeFromParent();
        mesh.dispose();
      }
      parts.length = 0;
      streaks.removeFromParent();
      streaks.dispose();
      for (const x of made) x.dispose();
    },
  };
}
