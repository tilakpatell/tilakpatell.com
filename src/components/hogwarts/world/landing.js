// Hogwarts’ landing drawn (rules/landing.js says where everything is at every moment): the ship you
// flew in on, in the grounds, lit by their sun and their sky, on its gear or ploughing its furrow;
// the smoke it trails and the column off the wreck, the earth it throws up or the downwash off the
// pitch; and the camera, which module.js holds where this says until the landing hands you the walk.
// The ship is the stock Falcon, the universe map’s own model on its finest detail
// (/models/universe/arrivals/falcon.glb), turned so its nose is −z (the file’s is +z), with landing
// gear of its own (lib/three/filmShip.js’s, which the model lacks).
//
// Draws while it plays: the ship (its model’s own), the puffs (one: cards on the GPU, placed each
// frame), the furrow (one). Once it is over the ship stays where it came to rest, its smoke thinning
// over the next minute and a half, and it is something the walk goes round (solids()).
//
//   createLanding({ scene, renderer, outcome, tier }) → {
//     ready: Promise (the model in, posed on its first frame, hidden from nothing),
//     plan, started, active, done, standing (you shown by the ship, as the camera comes round),
//     drive(dt, { camera, walker, ground, held, tell }) → the figure module.js draws (a frame of it),
//     start(), step(dt) → { at, look, fov } the camera’s, or null once done, seek(t) (a check’s),
//     walker: { at: [x, z], yaw } where you stand when it hands over,
//     solids() → the walk’s circles where it rests, once down,
//     after(dt): the wreck’s smoke on after the hand-over, dispose() }

import * as THREE from 'three';
import { MeshBasicNodeMaterial, MeshStandardNodeMaterial } from 'three/webgpu';
import { attribute, cameraProjectionMatrix, cos, length, mix, modelViewMatrix, positionGeometry, sin, smoothstep, texture, uv, vec2, vec3, vec4 } from 'three/tsl';
import { loadGltf } from '../../../lib/three/gltf';
import { gearOf } from '../../../lib/three/filmShip';
import { GLIDE, LIFT, cloudAt, dustAt, landingAt, landingPlan, scarOf, smokeAt, solidsOf } from '../rules/landing';
import { noiseTile } from './arrival/steam';
import { heightAt } from './terrain';

export const SHIP_URL = '/models/universe/arrivals/falcon.glb';
const PUFFS = { low: 90, mid: 140, high: 200, ultra: 240 };
const KIND = { smoke: 0, dust: 1, cloud: 2 };

// the ship: its model in a frame whose origin is the bottom of its hull under the middle, nose −z
async function shipOf(renderer) {
  const asset = await loadGltf(SHIP_URL, { renderer });
  if (!asset) return null;
  const model = asset.scene.clone(true);
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const middle = box.getCenter(new THREE.Vector3());
  // (its gear found under its hull while the model stands alone, in its own frame)
  const gear = gearOf(model, box, { floor: box.min.y - LIFT });
  const frame = new THREE.Group();
  frame.position.set(-middle.x, -box.min.y, -middle.z);
  frame.add(model);
  const turn = new THREE.Group();
  turn.rotation.y = Math.PI; // (the file’s nose is +z: the mandibles’ gap is there)
  turn.add(frame);
  const root = new THREE.Group();
  root.name = 'landing:ship';
  root.add(turn);
  const own = new Set();
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    // (its own copies, the cache’s being the site’s; the grounds lend it no reflections, so its
    // metal is taken down to what their sun and sky light read on)
    o.material = [].concat(o.material).map((m) => {
      const c = m.clone();
      if ('metalness' in c) c.metalness = Math.min(c.metalness ?? 0, 0.3);
      if ('roughness' in c) c.roughness = Math.max(c.roughness ?? 1, 0.5);
      own.add(c);
      return c;
    });
    if (o.material.length === 1) o.material = o.material[0];
  });
  for (const l of gear.legs) frame.add(l.group);
  return { root, gear, own };
}

// the puffs: cards turned to the eye, each placed from the CPU every frame (its middle and size, its
// opacity, turn and kind), shaded as a soft ball of smoke or earth, its edge eaten by a noise
function puffsOf(count) {
  const at = new Float32Array(count * 4); // x, y, z, size
  const look = new Float32Array(count * 4); // opacity, turn, kind, seed
  const geo = new THREE.PlaneGeometry(1, 1);
  const aAt = new THREE.InstancedBufferAttribute(at, 4).setUsage(THREE.DynamicDrawUsage);
  const aLook = new THREE.InstancedBufferAttribute(look, 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aAt', aAt);
  geo.setAttribute('aLook', aLook);
  const mat = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: true });
  mat.userData.noHouse = true;
  const tile = new THREE.DataTexture(noiseTile(64, { seed: 23 }), 64, 64, THREE.RedFormat, THREE.UnsignedByteType);
  tile.wrapS = tile.wrapT = THREE.RepeatWrapping;
  tile.magFilter = tile.minFilter = THREE.LinearFilter;
  tile.needsUpdate = true;
  const p4 = attribute('aAt', 'vec4');
  const l4 = attribute('aLook', 'vec4');
  const c = cos(l4.y);
  const s = sin(l4.y);
  const corner = positionGeometry.xy;
  const turned = vec2(corner.x.mul(c).sub(corner.y.mul(s)), corner.x.mul(s).add(corner.y.mul(c)));
  const mv = modelViewMatrix.mul(vec4(p4.xyz, 1));
  mat.vertexNode = cameraProjectionMatrix.mul(mv.add(vec4(turned.mul(p4.w), 0, 0)));
  const q = uv().sub(0.5).mul(2);
  const r = length(q);
  const cloud = texture(tile, q.mul(0.4).add(vec2(l4.w.mul(7.31), l4.w.mul(3.17)))).r;
  const body = smoothstep(1, 0.2, r.add(cloud.mul(0.5)));
  const top = q.y.mul(0.5).add(0.5);
  // smoke: a sooty grey, lighter where the sky lights its top; earth: a dry brown; the cloud it came
  // out of: white, its underside a cool grey
  const smoke = mix(vec3(0.08, 0.08, 0.085), vec3(0.34, 0.34, 0.36), top);
  const dust = mix(vec3(0.3, 0.24, 0.17), vec3(0.62, 0.53, 0.4), top);
  const white = mix(vec3(0.7, 0.73, 0.78), vec3(1, 1, 1), top);
  mat.colorNode = mix(mix(smoke, dust, l4.z.min(1)), white, l4.z.sub(1).max(0)).mul(cloud.mul(0.4).add(0.8));
  mat.opacityNode = body.mul(l4.x);
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const ident = new THREE.Matrix4();
  for (let j = 0; j < count; j++) mesh.setMatrixAt(j, ident);
  mesh.frustumCulled = false;
  mesh.renderOrder = 8;
  mesh.name = 'landing:puffs';
  return {
    mesh,
    set(list) {
      const n = Math.min(count, list.length);
      for (let i = 0; i < n; i++) {
        const p = list[i];
        at.set([p.at[0], p.at[1], p.at[2], p.size], i * 4);
        look.set([p.opacity, p.turn, KIND[p.kind] ?? 0, (p.turn * 0.159) % 1], i * 4);
      }
      mesh.count = n;
      aAt.needsUpdate = true;
      aLook.needsUpdate = true;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      tile.dispose();
      mesh.dispose?.();
    },
  };
}

// the furrow: a ribbon of turned earth laid on the ground along the plough, shown as far as the ship
// has got (its draw range); clods and streaks of a darker and a drier earth along it, its edges broken
// into the grass, not a ruled line
function furrowOf(points) {
  if (points.length < 2) return null;
  const WIDE = 9;
  const pos = [];
  const uvs = [];
  const idx = [];
  let along = 0;
  points.forEach((p, i) => {
    if (i) along += Math.hypot(p.at[0] - points[i - 1].at[0], p.at[2] - points[i - 1].at[2]);
    const a = points[Math.max(0, i - 1)].at;
    const b = points[Math.min(points.length - 1, i + 1)].at;
    const dx = b[0] - a[0];
    const dz = b[2] - a[2];
    const l = Math.hypot(dx, dz) || 1;
    // (narrow where it first bites, full width a few metres on)
    const w = (WIDE / 2) * Math.min(1, 0.35 + i * 0.12);
    for (const side of [-1, 1]) {
      const x = p.at[0] + (-dz / l) * w * side;
      const z = p.at[2] + (dx / l) * w * side;
      pos.push(x, heightAt(x, z) + 0.08, z);
      uvs.push(along, side < 0 ? 0 : 1);
    }
    if (i) {
      const k = (i - 1) * 2;
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); // (wound to face up: seen from above, not culled)
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = new MeshStandardNodeMaterial({ roughness: 1, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const tile = new THREE.DataTexture(noiseTile(64, { seed: 41 }), 64, 64, THREE.RedFormat, THREE.UnsignedByteType);
  tile.wrapS = tile.wrapT = THREE.RepeatWrapping;
  tile.magFilter = tile.minFilter = THREE.LinearFilter;
  tile.needsUpdate = true;
  const grain = texture(tile, uv().mul(vec2(1 / 7, 0.9))).r;
  const fine = texture(tile, uv().mul(vec2(1 / 1.6, 2.3)).add(vec2(0.37, 0.61))).r;
  const across = uv().y.mul(2).sub(1).abs();
  mat.colorNode = mix(vec3(0.07, 0.045, 0.028), vec3(0.2, 0.14, 0.085), grain.mul(0.6).add(fine.mul(0.4)));
  mat.opacityNode = smoothstep(1, 0.5, across.add(grain.sub(0.5).mul(0.6)).add(fine.sub(0.5).mul(0.3)));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 1;
  mesh.receiveShadow = true;
  mesh.name = 'landing:furrow';
  mesh.frustumCulled = false;
  geo.setDrawRange(0, 0);
  return {
    mesh,
    show(t) {
      let n = 0;
      while (n < points.length && points[n].t <= t) n++;
      geo.setDrawRange(0, Math.max(0, n - 1) * 6);
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      tile.dispose();
    },
  };
}

export function createLanding({ scene, renderer, outcome, tier = 'high' }) {
  const plan = landingPlan(outcome);
  if (!plan) return null;
  let ship = null;
  let t = 0;
  let started = false;
  let done = false;
  let told = false; // (the page told it is on)
  let stood = false; // (you put down by the ship)
  const puffs = puffsOf(PUFFS[tier] ?? 200);
  scene.add(puffs.mesh);
  const furrow = furrowOf(scarOf(plan));
  if (furrow) scene.add(furrow.mesh);

  const pose = (at) => {
    const now = landingAt(plan, at);
    if (ship) {
      const s = now.ship;
      ship.root.position.set(...s.at);
      ship.root.rotation.set(s.pitch, s.heading, s.bank, 'YXZ');
      ship.gear.set(s.gear);
      ship.root.updateMatrixWorld(true);
    }
    const list = [...smokeAt(plan, at).map((p) => ({ ...p, kind: 'smoke' })), ...dustAt(plan, at).map((p) => ({ ...p, kind: 'dust' })), ...cloudAt(plan, at).map((p) => ({ ...p, kind: 'cloud' }))];
    puffs.set(list);
    furrow?.show(at);
    return now.camera;
  };

  const ready = shipOf(renderer)
    .then((made) => {
      ship = made;
      if (ship) scene.add(ship.root);
      pose(0);
    })
    .catch(() => {});

  return {
    plan,
    ready,
    walker: plan.walker,
    get started() {
      return started;
    },
    get active() {
      return !done;
    },
    get done() {
      return done;
    },
    // (you are shown stood by the ship from as the camera begins to come round onto your view)
    get standing() {
      return started && t >= plan.T - GLIDE;
    },
    // (held on its first frame till then: the entry’s cover fades off it)
    start() {
      started = true;
    },
    step(dt) {
      if (done) return null;
      if (started) t = Math.min(plan.T, t + dt);
      const camera = pose(t);
      if (t >= plan.T) done = true;
      return camera;
    },
    // a frame of it in the world’s step: held on its first frame while the entry’s cover is over the
    // page (`held`), the camera posed, you shown stood by the ship as it comes round onto you and put
    // there for the walk once it is over; the page told it is on and off (`tell`: it keeps its HUD
    // off it). What the figure is drawn as (module.js’s eyeNow): none till you are stood there
    drive(dt, { camera, walker, ground, held, tell }) {
      if (!told) tell('landing', { on: (told = true) });
      if (!held && !started) started = true;
      const v = this.step(dt);
      // (put down before the camera is posed: placing the walker sets the camera at its eye)
      if ((this.standing || done) && !stood) walker.place(plan.walker.at, plan.walker.yaw);
      stood ||= this.standing || done;
      if (v) {
        camera.position.set(...v.at);
        camera.lookAt(...v.look);
        if (camera.fov !== v.fov) {
          camera.fov = v.fov;
          camera.updateProjectionMatrix();
        }
      }
      if (done) tell('landing', { on: false });
      if (!this.standing) return false;
      const w = walker.state;
      return { feet: [w.x, ground.floorAt(w.x, w.z), w.z], yaw: w.yaw, vx: 0, vz: 0, world: ground };
    },
    // (a check’s: straight to `at` seconds in, begun)
    seek(at) {
      started = true;
      t = Math.max(0, Math.min(plan.T, at));
      done = false;
    },
    // the smoke on off the wreck once you have the walk
    after(dt) {
      if (!done) return;
      t += dt;
      puffs.set(smokeAt(plan, t).map((p) => ({ ...p, kind: 'smoke' })));
    },
    solids: () => (started ? solidsOf(plan) : []),
    dispose() {
      ship?.root.removeFromParent();
      for (const m of ship?.own ?? []) m.dispose();
      puffs.mesh.removeFromParent();
      puffs.dispose();
      furrow?.mesh.removeFromParent();
      furrow?.dispose();
    },
  };
}
