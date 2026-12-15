// What a landing leaves to see, drawn for the dock (dockScene.js): the
// sparks off a skid (skidSparks.js), the deck lift in a home bay's floor,
// and what a ship that came in hard carries with it: smoke off its hull and
// the marks of its skid across the lift's deck.
//
// The hoist is why the lift is there to be seen at all. A home bay's seal
// ended on the ship standing in the bay and cut to it in a shaft, with
// nothing to say the one led to the other. A home bay hangs under its
// station, so the way in is up: the deck under the ship is ringed in the
// station's light as the bay fills, then lifts off the floor with the ship
// on it, up between four rails of light (dockStates.js's `hoist`), and the
// lift's shaft is where it went; back from the station, it comes down the
// same rails onto the same seat. The light is thin on purpose: a whole
// column of it, added over the picture, was a flat orange slab across the
// bay with the ship lost in it. Six small draws while a bay is shut on a
// ship, none otherwise: the dark where the deck was, the ring round it, the
// deck's plate and its lit edge, the glow under the plate's rim, and the
// rails.
//
// The smoke is laid over what is behind it by its own alpha (crashSmoke.js's
// way, an over and not an add: light added only brightens, and a dozen
// puffs of it would wash the lift out): a quad a puff, facing the camera,
// each instance its own colour and alpha. One draw while a wreck smokes,
// one more for the marks under it, none for a ship that set down gently.
//
// Everything on the map is drawn under one root that the dock moves with
// the bay (carry): a bay goes round the sun with its station, and sparks
// left where they were thrown fell behind the ship that threw them.
//
//   HOIST = { r, up, over, thick, rails, rail, glow }: the deck plate's radius, how far up the bay shows it going,
//     how far over the floor its seat is laid, how thick it is, how tall the rails of light it goes up and how
//     thick each, in the ship's sizes; glow: the most of the rails' alpha
//   WRECK = { puffs, every, life, rise, drift, from, to, most, glow, spread }: the smoke's pool, the seconds
//     between puffs, a puff's seconds [least, most], how fast it rises and drifts (sizes a second), its size born
//     and spent (sizes), its most alpha, the seconds the fire lights it, and how far from the ship's middle it
//     starts (sizes)
//   createBayFx({ map, reduced }) → {
//     carry(d): the root moved by how far the bay has gone ([x, y, z])
//     into(parent | null): the root under another holder than the map (a station's own space, hangarRun.js's
//       stage: what is thrown in the map's units is drawn there), or back under the map
//     skid({ at, dir, speed, size, floor, k }, dt): sparks thrown this frame (nothing with less motion)
//     hoist({ at, size, up, lit, colour } | null): the deck plate under a ship whose seat is at `at` (the
//       floor), `up` of the way up (0 … 1), ringed `lit` (0 … 1) in `colour`
//     wreck(parent, { at, size, heat } | null): smoke from `at` in `parent`'s space (the map's root for null), a
//       puff every WRECK.every seconds while it is set; null lets what is in the air fade
//     marks(parent, { radius, x, yaw, r, k, turn } | null): the skid's marks on a lift's deck of `radius`, the ship
//       of radius `r` lying `x` off its middle turned `yaw`, `k` how hard (0 … 1), the deck itself turned `turn`;
//       null takes them off
//     step(dt, camera), clear(), dispose()
//   }

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hasCanvas } from '../../../lib/canvas';
import { puffTexture } from '../crashBits';
import { createSkidSparks, skidCount } from './skidSparks';

export const HOIST = Object.freeze({ r: 1.15, up: 6, over: 0.1, thick: 0.12, rails: 14, rail: 0.016, glow: 0.45 }); // (r: the lift's own deck against a ship on it, liftShaft.js's nine metres)
export const WRECK = Object.freeze({ puffs: 18, every: 0.14, life: Object.freeze([1.5, 2.6]), rise: Object.freeze([0.9, 1.8]), drift: 0.35, from: 0.45, to: 1.7, most: 0.55, glow: 0.3, spread: 0.55 });
const SPARKS = 96;
const SOOT = [0.11, 0.1, 0.1];
const ASH = [0.34, 0.33, 0.32];
const EMBER = [1.9, 0.7, 0.2];
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

export function createBayFx({ map, reduced = false }) {
  const own = [];
  const keep = (x) => (own.push(x), x);
  const root = new THREE.Group();
  root.name = 'bay-fx';
  map.add(root);

  // ── sparks: a head and a tail a spark, their light added ──
  const pool = createSkidSparks(SPARKS);
  const sparkGeo = keep(new THREE.BufferGeometry());
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(pool.positions, 3).setUsage(THREE.DynamicDrawUsage));
  sparkGeo.setAttribute('color', new THREE.BufferAttribute(pool.colours, 3).setUsage(THREE.DynamicDrawUsage));
  const sparks = new THREE.LineSegments(sparkGeo, keep(new THREE.LineBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false })));
  sparks.name = 'bay-sparks';
  sparks.frustumCulled = false;
  sparks.visible = false;
  sparks.renderOrder = 3;
  root.add(sparks);

  // ── the deck lift: its seat in the floor, the plate that leaves it with the ship, and the light it goes up ──
  // (all in the plate's radii: the group is scaled by it)
  const hoistGroup = new THREE.Group();
  hoistGroup.name = 'bay-hoist';
  hoistGroup.visible = false;
  // the seat: where the plate was, dark once it has gone, and the ring round it
  const discMat = keep(new THREE.MeshBasicMaterial({ color: '#020304', transparent: true, opacity: 0 }));
  const disc = new THREE.Mesh(keep(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2)), discMat);
  const ringMat = keep(new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, toneMapped: false, depthWrite: false }));
  const ring = new THREE.Mesh(keep(new THREE.RingGeometry(1, 1.09, 64).rotateX(-Math.PI / 2)), ringMat);
  ring.position.y = 0.004;
  ring.renderOrder = 2;
  // the plate: a dark slab, a lit band round its edge (seen from the deck's camera as it goes up past it)
  const T = HOIST.thick / HOIST.r;
  // (the slab the deck's own grey, whatever the station's colour: tinted with it, the plate was an orange disc)
  const slab = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.985, 0.985, T, 48).translate(0, -T / 2, 0)), keep(new THREE.MeshBasicMaterial({ color: '#2a2d33' })));
  const plateMat = keep(new THREE.MeshBasicMaterial({ toneMapped: false }));
  const plate = new THREE.Mesh(keep(new THREE.CylinderGeometry(1, 1, T * 0.4, 48, 1, true).translate(0, -T / 2, 0)), plateMat);
  plate.add(slab);
  // its rim's glow from under, and the rails of light it goes up: light added, bright at the floor and gone by the top
  const underMat = keep(new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  const under = new THREE.Mesh(keep(new THREE.RingGeometry(0.86, 0.99, 48).rotateX(Math.PI / 2)), underMat);
  under.renderOrder = 2;
  // (four of them, at the plate's quarters, a unit tall: scaled to HOIST.rails by the hoist)
  const W = HOIST.rail / HOIST.r;
  const posts = [0, 1, 2, 3].map((i) => {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    return new THREE.CylinderGeometry(W, W, 1, 6, 1, true).translate(Math.cos(a) * 1.06, 0.5, Math.sin(a) * 1.06);
  });
  const beamGeo = keep(mergeGeometries(posts));
  for (const g of posts) g.dispose();
  {
    // (their light in their vertices: all of it at the foot, none at the top, so they fade up with no picture to load)
    const pos = beamGeo.attributes.position;
    const a = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) a.fill(pos.getY(i) < 0.5 ? 1 : 0, i * 3, i * 3 + 3);
    beamGeo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  }
  const beamMat = keep(new THREE.MeshBasicMaterial({ color: '#ffffff', vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.renderOrder = 2;
  hoistGroup.add(disc, ring, plate, under, beam);
  root.add(hoistGroup);
  const lit = new THREE.Color();

  // ── a wreck's smoke: a quad a puff, each its own colour and alpha ──
  const puffTex = hasCanvas() ? keep(puffTexture()) : null;
  const smokeGeo = keep(new THREE.PlaneGeometry(1, 1));
  const tints = new THREE.InstancedBufferAttribute(new Float32Array(WRECK.puffs * 4), 4).setUsage(THREE.DynamicDrawUsage);
  smokeGeo.setAttribute('color', tints);
  const smoke = new THREE.InstancedMesh(smokeGeo, keep(new THREE.MeshBasicMaterial({ map: puffTex, vertexColors: true, depthWrite: false, transparent: true })), WRECK.puffs);
  smoke.name = 'bay-smoke';
  smoke.frustumCulled = false;
  smoke.visible = false;
  smoke.renderOrder = 4;
  for (let i = 0; i < WRECK.puffs; i++) smoke.setMatrixAt(i, ZERO);
  root.add(smoke);
  const puffs = Array.from({ length: WRECK.puffs }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), age: 0, max: 0, size: 1, spin: 0, turn: 0 }));
  let wreck = null; // { at, size, heat }
  let puffAt = 0;
  let nextPuff = 0;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const m4 = new THREE.Matrix4();
  const faceQ = new THREE.Quaternion();
  const q = new THREE.Quaternion();
  const spinQ = new THREE.Quaternion();
  const Z = new THREE.Vector3(0, 0, 1);
  const s3 = new THREE.Vector3();

  // ── the skid's marks on the lift's deck: one picture, laid just over it ──
  let marked = null; // { mesh, key }
  const unmark = () => {
    if (!marked) return;
    marked.mesh.removeFromParent();
    marked.mesh.geometry.dispose();
    marked.mesh.material.map?.dispose();
    marked.mesh.material.dispose();
    marked = null;
  };
  const paintMarks = ({ radius, x, yaw, r, k }) => {
    const D = 512;
    const c = document.createElement('canvas');
    c.width = c.height = D;
    const g = c.getContext('2d');
    const px = D / (2 * radius); // (pixels a metre; the picture's foot is the deck's +z, where the ship came in from)
    const at = (mx, mz) => [D / 2 + mx * px, D / 2 + mz * px];
    g.lineCap = 'round';
    // (where each side of its hull lies now, turned as it was left; the gouges run in from the deck's edge to them)
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    for (const side of [-1, 1]) {
      const sep = side * r * 0.42;
      const end = at(x + cos * sep, -sin * sep);
      const from = at(sep * 0.7, radius * 0.98);
      const mid = at(sep * 0.7, radius * 0.25);
      for (const [w, a] of [[r * 0.22, 0.32], [r * 0.09, 0.7]]) {
        g.strokeStyle = `rgba(8,7,6,${a * k})`;
        g.lineWidth = w * px;
        g.beginPath();
        g.moveTo(...from);
        g.quadraticCurveTo(...mid, ...end);
        g.stroke();
      }
    }
    // (scorched where it stopped, and a spatter of it flung on the way it slewed)
    const [sx, sy] = at(x, 0);
    const blot = g.createRadialGradient(sx, sy, r * 0.2 * px, sx, sy, r * 1.15 * px);
    blot.addColorStop(0, `rgba(6,5,5,${0.7 * k})`);
    blot.addColorStop(0.6, `rgba(10,8,7,${0.4 * k})`);
    blot.addColorStop(1, 'rgba(10,8,7,0)');
    g.fillStyle = blot;
    g.fillRect(0, 0, D, D);
    let seed = 11;
    const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < 46; i++) {
      const a = Math.PI / 2 - yaw * 0.5 + (rand() - 0.5) * 2.2 + Math.PI;
      const d = r * (0.7 + rand() * 0.9);
      const [fx, fy] = at(x + Math.cos(a) * d, Math.sin(a) * d);
      g.fillStyle = `rgba(8,7,6,${(0.2 + rand() * 0.35) * k})`;
      g.beginPath();
      g.ellipse(fx, fy, (0.05 + rand() * 0.16) * r * px, (0.02 + rand() * 0.05) * r * px, a, 0, Math.PI * 2);
      g.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };

  return {
    carry(d) {
      root.position.set(d[0], d[1], d[2]);
    },
    into(parent) {
      const to = parent ?? map;
      if (root.parent !== to) to.add(root);
    },
    skid(o, dt) {
      if (reduced || !o) return;
      const n = skidCount(o.speed, dt, o.k ?? 1);
      if (n > 0) pool.emit({ ...o, count: n });
      sparks.visible = true;
    },
    hoist(o) {
      if (!o) return void (hoistGroup.visible = false);
      const z = o.size;
      const up = Math.min(1, Math.max(0, o.up ?? 0));
      const on = Math.min(1, Math.max(0, o.lit ?? 0));
      hoistGroup.position.set(o.at[0], o.at[1] + HOIST.over * z, o.at[2]);
      hoistGroup.scale.setScalar(HOIST.r * z);
      lit.set(o.colour ?? '#cfe8ff');
      // (the seat dark at once as the plate leaves it: where the deck was, not the floor)
      const gone = Math.min(1, up * 12);
      discMat.opacity = gone * gone * (3 - 2 * gone);
      disc.visible = discMat.opacity > 0.002;
      ringMat.opacity = on;
      ringMat.color.copy(lit).multiplyScalar(1.7);
      ring.visible = on > 0.002;
      // (the plate, in its own radii up; drawn only once the bay has its air: before that the floor is the floor)
      const h = (up * HOIST.up) / HOIST.r;
      plate.position.y = h + 0.006;
      plate.visible = on > 0.5;
      plateMat.color.copy(lit).multiplyScalar(1.5);
      under.position.y = h - HOIST.thick / HOIST.r - 0.004;
      underMat.color.copy(lit);
      underMat.opacity = 0.5 * gone;
      under.visible = underMat.opacity > 0.002;
      // (the rails it goes up: on as the bay's air is in, brighter while the plate is on them)
      beam.scale.y = HOIST.rails / HOIST.r;
      beamMat.color.copy(lit);
      beamMat.opacity = HOIST.glow * on * on * (0.5 + 0.5 * gone);
      beam.visible = beamMat.opacity > 0.002;
      hoistGroup.visible = ring.visible || plate.visible || beam.visible || disc.visible;
    },
    wreck(parent, o) {
      if (smoke.parent !== (parent ?? root)) {
        (parent ?? root).add(smoke);
        for (const pf of puffs) pf.max = 0; // (another place: nothing of the last one's hangs in it)
      }
      wreck = o && puffTex && !reduced ? { at: [...o.at], size: o.size, heat: o.heat ?? 1 } : null;
    },
    marks(parent, o) {
      const key = o && parent ? [o.radius, o.x, o.yaw, o.r, o.k, o.turn ?? 0].map((v) => v.toFixed(3)).join('|') : null;
      if (marked && (marked.key !== key || marked.mesh.parent !== parent)) unmark();
      if (!key || marked || !hasCanvas() || !(o.k > 0)) return;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2 * o.radius, 2 * o.radius).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: paintMarks(o), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      mesh.name = 'lift-skid-marks';
      mesh.position.y = 0.02;
      mesh.rotation.y = o.turn ?? 0;
      mesh.renderOrder = 1;
      parent.add(mesh);
      marked = { mesh, key };
    },
    step(dt, camera) {
      if (!sparks.visible && !wreck && !smoke.visible) return; // (nothing in the air: most frames)
      if (sparks.visible) {
        const live = pool.step(dt);
        sparkGeo.attributes.position.needsUpdate = true;
        sparkGeo.attributes.color.needsUpdate = true;
        sparks.visible = live > 0;
      }
      // a puff every so often while it smokes, off somewhere on the hull
      if (wreck) {
        puffAt -= dt;
        while (puffAt <= 0) {
          puffAt += WRECK.every / Math.max(0.2, wreck.heat);
          const pf = puffs[nextPuff];
          nextPuff = (nextPuff + 1) % WRECK.puffs;
          const z = wreck.size;
          pf.p.set(wreck.at[0] + rnd(-1, 1) * WRECK.spread * z, wreck.at[1], wreck.at[2] + rnd(-1, 1) * WRECK.spread * z);
          pf.v.set(rnd(-1, 1) * WRECK.drift * z, rnd(...WRECK.rise) * z, rnd(-1, 1) * WRECK.drift * z);
          pf.age = 0;
          pf.max = rnd(...WRECK.life);
          pf.size = z * rnd(0.8, 1.2);
          pf.spin = rnd(0, Math.PI * 2);
          pf.turn = rnd(-0.6, 0.6);
        }
      }
      let any = false;
      // (the puffs face the camera: their parent's turn undone, then the camera's)
      if (camera && smoke.parent) faceQ.copy(smoke.parent.getWorldQuaternion(q).invert().multiply(camera.quaternion));
      for (let i = 0; i < WRECK.puffs; i++) {
        const pf = puffs[i];
        if (!(pf.age < pf.max)) {
          smoke.setMatrixAt(i, ZERO);
          tints.setXYZW(i, 0, 0, 0, 0);
          continue;
        }
        any = true;
        pf.age += dt;
        const k = Math.min(1, pf.age / pf.max);
        pf.v.multiplyScalar(Math.exp(-dt * 0.5));
        pf.p.addScaledVector(pf.v, dt);
        const size = pf.size * (WRECK.from + (WRECK.to - WRECK.from) * (1 - (1 - k) ** 2));
        spinQ.setFromAxisAngle(Z, pf.spin + pf.turn * pf.age);
        smoke.setMatrixAt(i, m4.compose(pf.p, q.copy(faceQ).multiply(spinQ), s3.set(size, size, 1)));
        // (in over a tenth of a second, out as the square of what is left past a third; lit by what burns under it
        // at first, soot thinning to ash)
        const inK = Math.min(1, pf.age / 0.12);
        const left = Math.min(1, (1 - k) / (2 / 3));
        const glow = Math.max(0, 1 - pf.age / WRECK.glow);
        const ash = k;
        tints.setXYZW(i, SOOT[0] + (ASH[0] - SOOT[0]) * ash + EMBER[0] * glow * 0.5, SOOT[1] + (ASH[1] - SOOT[1]) * ash + EMBER[1] * glow * 0.5, SOOT[2] + (ASH[2] - SOOT[2]) * ash + EMBER[2] * glow * 0.5, WRECK.most * inK * left * left);
      }
      smoke.visible = any;
      if (any || smoke.instanceMatrix.version === 0) {
        smoke.instanceMatrix.needsUpdate = true;
        tints.needsUpdate = true;
      }
    },
    clear() {
      pool.clear();
      sparks.visible = false;
      hoistGroup.visible = false;
      wreck = null;
      for (const pf of puffs) pf.max = 0;
      smoke.visible = false;
      root.add(smoke);
      unmark();
      root.position.set(0, 0, 0);
    },
    dispose() {
      this.clear();
      root.removeFromParent();
      smoke.dispose();
      for (const x of own) x.dispose?.();
    },
  };
}
