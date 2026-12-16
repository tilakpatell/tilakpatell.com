// The fleet that keeps the hyperspace gate, drawn (gateFleetPlan.js has its
// numbers): Star Destroyers on station round the mouth, and ones dropping
// out of hyperspace down their lanes and away again, and one more each time
// the gate surges, spat out as the surge ends (gateFleetPlan.js's SPAT, by
// the gate's show, portalShow.js's SHOWS.gate, on the clock it is given:
// the same one the gate's draw plays its surges by, planets.js). The
// distant fleet shares an instanced hull. A pair of full ships takes over
// nearby (one on a small budget). Their detailing is already instanced,
// so keep those nodes inside each ship and share its geometry and maps.
//
// buildGateFleet(r, { small }) → { group, mount(model, { warm }), mountMaster(model, { warm }), update(t, camera), flash(), dispose() }
// r: the gate's radius. The group is in the gate's own frame (+y its front,
// +z up): whoever hangs it stands it as the gate stands (planets.js, with
// the gate's own `stand`). flash(): how much the mouth flares for a ship
// coming out this moment, 0 … 1. warm(root) → a promise: the instanced
// parts' shaders made before they're shown. The model comes warmed as plain
// meshes, and drawn as instances each part is another shader: made on the
// frame the gate first came into view, three of them stopped it for 133 ms.

import * as THREE from 'three';
import '../../lib/three/engineBank'; // (the engines' bank, for lightImperial to put on a Star Destroyer's own hull)
import { lightImperial } from '../../lib/three/imperial';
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
  // The two files have slightly different bounds. Fit each before
  // attaching its exhaust so both cuts follow the very same ship matrix.
  const fitOf = (model) => {
    const box = new THREE.Box3().setFromObject(model, true);
    const dims = box.getSize(new THREE.Vector3());
    const mid = box.getCenter(new THREE.Vector3());
    const k = 1 / Math.max(dims.x, dims.y, dims.z, 1e-6);
    return new THREE.Matrix4().makeScale(k, k, k).multiply(new THREE.Matrix4().makeTranslation(-mid.x, -mid.y, -mid.z));
  };
  let disposed = false;
  const stage = (root, warm, show) => {
    if (warm) {
      try {
        Promise.resolve(warm(root)).catch(() => {}).then(() => { if (!disposed) show(); });
        return;
      } catch {
        // As for a rejected warm, let the first draw compile the shaders.
      }
    }
    show();
  };
  const close = [];
  const eye = new THREE.Vector3();
  const clip = new THREE.Matrix4();
  const view = new THREE.Frustum();
  const bound = new THREE.Sphere();
  const slots = Array.from({ length: count }, () => ({ pose: new THREE.Matrix4(), rank: Infinity, used: false }));
  const put = (i, matrix) => {
    slots[i].pose.copy(matrix);
    slots[i].used = false;
  };
  const draw = (n, camera) => {
    // Prioritise the ships largest in the camera's view. Work in gate
    // space so this also holds for a tilted gate or a shifted map.
    const near = close[0]?.parent === group && camera?.isCamera;
    if (near) {
      group.worldToLocal(camera.getWorldPosition(eye));
      view.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(group.matrixWorld));
      for (let i = 0; i < n; i++) {
        const slot = slots[i];
        bound.center.setFromMatrixPosition(slot.pose);
        bound.radius = slot.pose.getMaxScaleOnAxis() * 0.65;
        // The jump stretches a stern, not the distance at which to
        // upgrade the model. Read its unstretched size across the beam.
        const length = x.setFromMatrixColumn(slot.pose, 0).length();
        slot.rank = view.intersectsSphere(bound) ? eye.distanceTo(bound.center) / length : Infinity;
      }
    }
    for (const hull of close) {
      if (hull.parent !== group) continue; // warming out of sight
      let best = null;
      if (near) {
        for (let i = 0; i < n; i++) {
          const slot = slots[i];
          if (!slot.used && slot.rank < (best?.rank ?? 8)) best = slot;
        }
      }
      hull.visible = Boolean(best);
      if (!best) continue;
      best.used = true;
      hull.matrix.copy(best.pose);
      hull.matrixWorldNeedsUpdate = true;
    }
    let far = 0;
    for (let i = 0; i < n; i++) {
      if (slots[i].used) continue;
      for (const { mesh, base } of parts) mesh.setMatrixAt(far, m.multiplyMatrices(slots[i].pose, base));
      far++;
    }
    for (const { mesh } of parts) {
      mesh.count = far;
      mesh.instanceMatrix.needsUpdate = true;
    }
  };

  const at = [0, 0, 0];
  return {
    group,
    mountMaster(model, { warm = null } = {}) {
      if (disposed || !model || close.length) return false;
      const unit = new THREE.Group();
      fitOf(model).decompose(unit.position, unit.quaternion, unit.scale);
      const exhaust = lightImperial('destroyer', model, { fill: false }); // (on the one picture, as the one you fly: no fill)
      if (exhaust) {
        own(exhaust.geometry);
        if (exhaust.material.map) own(exhaust.material.map);
      }
      unit.add(model);
      const ship = new THREE.Group();
      ship.name = 'gate-master';
      ship.matrixAutoUpdate = false;
      ship.add(unit);
      close.push(ship);
      if (!small) close.push(ship.clone(true));
      const staged = new THREE.Group();
      staged.add(...close);
      stage(staged, warm, () => {
        for (const hull of close) hull.visible = false;
        group.add(...close);
      });
      return true;
    },
    mount(model, { warm = null } = {}) {
      if (disposed || parts.length || !model) return false;
      const staged = new THREE.Group();
      const fit = fitOf(model);
      // One instanced exhaust part shared across the distant guard ships.
      const exhaust = lightImperial('destroyer', model, { fill: false }); // (on the one picture, as the one you fly: no fill)
      model.updateMatrixWorld(true);
      model.traverse((o) => {
        if (!o.isMesh) return;
        // (lit as the map lights every model, kit.js's `fit`: no mirror metal under one far sun)
        // and its dark side lifted a little, blue: the mouth's light on it, this far from any sun (its lit windows stay as they are)
        for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
          if ('metalness' in mat) mat.metalness = 0;
          if ('roughness' in mat) mat.roughness = Math.max(mat.roughness ?? 1, 0.75);
          // The distant cut bakes panel colour into its vertices. Match
          // the painted alloy and its cool bounce on the textured master.
          if (mat.name === 'Imperial alloy' && mat.vertexColors) mat.color.setRGB(0.78, 0.79, 0.82);
          if (mat.emissive && !mat.emissiveMap) mat.emissive.setRGB(0.004, 0.006, 0.009);
        }
        const mesh = new THREE.InstancedMesh(o.geometry, o.material, count);
        if (o === exhaust) {
          mesh.onBeforeRender = exhaust.onBeforeRender.bind(exhaust);
          mesh.renderOrder = exhaust.renderOrder;
          own(exhaust.geometry);
          own(exhaust.material);
          if (exhaust.material.map) own(exhaust.material.map);
        }
        mesh.frustumCulled = false; // (its instances stand all round the gate: the part's own bounds say nothing)
        parts.push({ mesh, base: fit.clone().multiply(o.matrixWorld) });
        staged.add(mesh);
      });
      staged.add(streaks);
      this.update(0);
      stage(staged, warm, () => group.add(...staged.children));
      return true;
    },
    update(t, camera) {
      flare = 0;
      const arrivals = lanes.map((lane) => (lane === SPAT ? spatShipAt(SHOWS.gate, t) : arrivalAt(lane, t)));
      for (const a of arrivals) flare = Math.max(flare, a?.flash ?? 0);
      if (!parts.length && !close.length) return;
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
      draw(n, camera);
    },
    flash: () => flare,
    dispose() {
      disposed = true;
      // A full ship shares its geometry and maps with the page, the
      // cloned materials with its twin and the instance buffers with none.
      const materials = new Set();
      for (const hull of close) {
        hull.removeFromParent();
        hull.traverse((o) => {
          if (o.isInstancedMesh) o.dispose();
          if (o.isMesh) for (const mat of [].concat(o.material)) materials.add(mat);
        });
      }
      for (const mat of materials) mat.dispose();
      close.length = 0;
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
