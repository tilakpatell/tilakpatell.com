// The Terminal’s own scene: its three breakers and its core (the things-to-do
// lane’s showing of a use spot, places/homeDo.js; the core’s own lane makes
// them its own). A breaker box on a wall at each of terminal.js’s breaker
// spots (the Meshy box, scripts/meshy-home-do.mjs, with a lever built here
// since it is thrown; a box built in code until the model is in, or if it
// never comes), its lamp red till it is in. The core hangs from the hall’s
// roof north of the racks: a column of light in a housing with three rings
// round it. Each breaker thrown lights and spins one ring; with all three in
// the core comes up, its bands running and the floor under it lit. What is
// thrown is the store’s (homeDo.at('terminal')), so it is as you left it on
// another visit. No light of its own: everything here glows, unlit.
//
//   createScene({ tier, accent, plan, things, inRoom, keep, load, doing }) → { ready, update(dt), use(spot),
//     offers(spot), dispose() }
//   LEVER = { off, on, time }: the lever’s angles, radians (up, down), and the seconds a throw takes
//   breakerUrl(tier) → the box’s file, by the quality level’s cut

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { creased, grain } from '../../../../lib/three/grain';
import { ASIDE } from './terminal';

export const LEVER = Object.freeze({ off: -0.9, on: 0.9, time: 0.28 });
const CUTS = Object.freeze({ ultra: 'hq', high: 'hq', mid: '', low: 'lo' });
export const breakerUrl = (tier = 'high') => `/models/universe/home/do/breaker${CUTS[tier] ?? ''}.glb`;
const BOX = Object.freeze({ w: 0.5, h: 0.95, d: 0.12, y: 1.15 }); // the box built in code, and how high every box hangs (its foot)
const SIZE = 1.3; // every box drawn this much bigger than made, its lever and lamp clear of your lead’s head: it is read over a shoulder
const CORE = Object.freeze({ z: 7.5, r: 0.42, y0: 3.1, y1: 5.6 }); // metres from the hall’s north end; its radius; its foot and its top
const DOWN = new THREE.Color('#ff3b2f');
const UP = new THREE.Color('#5dffa0');

const tinted = (g, colour) => {
  const c = new THREE.Color(colour);
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
};
const ease = (now, to, dt, rate) => now + (to - now) * Math.min(1, dt * rate);

export function createScene({ tier = 'high', accent = '#5dffa0', plan, things, inRoom, keep, load, doing }) {
  const spots = things.spots.filter((s) => s.kind === 'use' && s.use.startsWith('breaker-'));
  const lowTier = tier === 'low';
  const seg = lowTier ? 12 : 20;
  const steel = keep(grain(new THREE.MeshStandardMaterial({ color: '#2a2f38', metalness: 0.75, roughness: 0.42 }), 'metal', { tier }));
  const painted = keep(grain(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.4 }), 'metal', { tier }));

  // ── the breakers ──
  // the lever: a steel arm out of the slot and a red grip across its end, one mesh
  const arm = tinted(new THREE.CylinderGeometry(0.018, 0.018, 0.24, seg).rotateX(Math.PI / 2).translate(0, 0, 0.12), '#c9ced6');
  const grip = tinted(new THREE.CapsuleGeometry(0.03, 0.14, 6, seg).rotateZ(Math.PI / 2).translate(0, 0, 0.25), '#d8402c');
  const leverGeo = keep(mergeGeometries([arm, grip], false));
  arm.dispose();
  grip.dispose();
  const boxGeo = keep(creased(new THREE.BoxGeometry(BOX.w, BOX.h, BOX.d).translate(0, BOX.h / 2, BOX.d / 2)));
  const lampGeo = keep(new THREE.SphereGeometry(0.026, 16, 12));
  const lampMat = keep(new THREE.MeshBasicMaterial({ toneMapped: false }));
  const lamps = new THREE.InstancedMesh(lampGeo, lampMat, Math.max(1, spots.length));
  lamps.name = 'terminal-breaker-lamps';
  lamps.frustumCulled = false;
  inRoom('hall', lamps);
  const m4 = new THREE.Matrix4();
  const colour = new THREE.Color();
  // the lever in the slot at the box’s middle, the lamp on the lens near its top
  const place = (b, i, h, d) => {
    b.lever.position.set(0, h * 0.5, d - 0.035);
    const out = (d - 0.004) * SIZE;
    lamps.setMatrixAt(i, m4.makeScale(SIZE, SIZE, SIZE).setPosition(b.at[0] + b.out[0] * out, BOX.y + h * 0.745 * SIZE, b.at[1] + b.out[1] * out));
    lamps.instanceMatrix.needsUpdate = true;
  };
  const breakers = spots.map((s, i) => {
    const nx = s.x - s.px;
    const nz = s.z - s.pz;
    // (the box is a step along the wall from where you face: terminal.js’s ASIDE)
    const bx = s.px - (Math.abs(nx) > Math.abs(nz) ? 0 : ASIDE);
    const bz = s.pz - (Math.abs(nx) > Math.abs(nz) ? ASIDE : 0);
    const group = new THREE.Group();
    group.name = `terminal-${s.use}`;
    group.position.set(bx, BOX.y, bz);
    group.rotation.y = Math.atan2(nx, nz);
    group.scale.setScalar(SIZE);
    const body = new THREE.Mesh(boxGeo, steel);
    const lever = new THREE.Mesh(leverGeo, painted);
    group.add(body, lever);
    inRoom('hall', group);
    const l = Math.hypot(nx, nz) || 1;
    const b = { spot: s, at: [bx, bz], group, body, lever, out: [nx / l, nz / l], k: doing?.seen('use', s.use) ? 1 : 0, glow: 0 };
    b.glow = b.k;
    lever.rotation.x = LEVER.off + (LEVER.on - LEVER.off) * b.k;
    place(b, i, BOX.h, BOX.d);
    return b;
  });
  let gone = false;
  // (the Meshy box in place of the one built here, once it is in: stood on its foot, its back to the wall)
  const ready = spots.length
    ? Promise.resolve(load(breakerUrl(tier)))
        .then((gltf) => {
          if (gone || !gltf?.scene) return;
          const size = new THREE.Box3().setFromObject(gltf.scene);
          breakers.forEach((b, i) => {
            const model = gltf.scene.clone(true);
            model.position.set(-(size.min.x + size.max.x) / 2, -size.min.y, -size.min.z);
            b.group.remove(b.body);
            b.group.add(model);
            b.body = model;
            place(b, i, size.max.y - size.min.y, size.max.z - size.min.z);
          });
        })
        .catch(() => undefined)
    : Promise.resolve();

  // ── the core, hanging north of the racks ──
  const hall = plan.rooms.find((r) => r.id === 'hall');
  const cz = hall.z - hall.d / 2 + CORE.z;
  const core = new THREE.Group();
  core.name = 'terminal-core';
  core.position.set(0, 0, cz);
  // its housing at the roof and its collar at its foot
  const housing = new THREE.Mesh(
    keep(mergeGeometries([creased(new THREE.CylinderGeometry(1.05, 1.2, 0.5, seg * 2).translate(0, CORE.y1 + 0.15, 0)), creased(new THREE.CylinderGeometry(CORE.r + 0.16, CORE.r + 0.06, 0.22, seg * 2).translate(0, CORE.y0 - 0.02, 0))], false)),
    steel,
  );
  // the column: bands of light on a canvas, running up it while the core is up
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  const ctx = canvas?.getContext?.('2d') ?? null;
  let bands = null;
  if (ctx) {
    canvas.width = 64;
    canvas.height = 256;
    ctx.fillStyle = '#1a1a1a';
    ctx.fillRect(0, 0, 64, 256);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let y = 0; y < 256; y += 4) {
      for (let x = 0; x < 64; x += 8) {
        const v = rnd();
        if (v < 0.42) continue;
        ctx.fillStyle = `rgba(255, 255, 255, ${0.25 + v * 0.75})`;
        ctx.fillRect(x + 1, y, 6, 2);
      }
    }
    bands = keep(new THREE.CanvasTexture(canvas));
    bands.wrapS = bands.wrapT = THREE.RepeatWrapping; // (tiled: it runs up the column, and round it)
    bands.repeat.set(3, 1.5);
  }
  const columnMat = keep(new THREE.MeshBasicMaterial({ map: bands, toneMapped: false, color: DOWN.clone().multiplyScalar(0.5) }));
  const column = new THREE.Mesh(keep(new THREE.CylinderGeometry(CORE.r, CORE.r, CORE.y1 - CORE.y0, seg * 2, 1, true).translate(0, (CORE.y0 + CORE.y1) / 2, 0)), columnMat);
  // three rings round it, one a breaker
  const ringGeo = keep(new THREE.TorusGeometry(0.82, 0.04, 12, seg * 3).rotateX(Math.PI / 2));
  const rings = [0, 1, 2].map((i) => {
    const material = keep(new THREE.MeshBasicMaterial({ toneMapped: false }));
    const mesh = new THREE.Mesh(ringGeo, material);
    mesh.position.y = CORE.y0 + 0.45 + i * 0.8;
    mesh.rotation.z = (i - 1) * 0.22;
    core.add(mesh);
    return { mesh, material, speed: 0, tilt: (i - 1) * 0.22 };
  });
  // the floor under it: a ring and a soft pool, lit as the core comes up
  const poolGeo = keep(new THREE.CircleGeometry(2.6, seg * 2).rotateX(-Math.PI / 2).translate(0, 0.025, 0));
  const poolTex = (() => {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext?.('2d');
    if (!g) return null;
    const grad = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,0.55)');
    grad.addColorStop(0.3, 'rgba(255,255,255,0.2)');
    grad.addColorStop(0.36, 'rgba(255,255,255,0.75)');
    grad.addColorStop(0.4, 'rgba(255,255,255,0.14)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    return keep(new THREE.CanvasTexture(c));
  })();
  const poolMat = keep(new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  const pool = new THREE.Mesh(poolGeo, poolMat);
  core.add(housing, column, pool);
  inRoom('hall', core);

  const upColour = new THREE.Color(accent).lerp(UP, 0.6);
  let up = doing?.done('breakers') ? 1 : 0;
  let clock = 0;
  const paint = () => {
    breakers.forEach((b, i) => {
      colour.copy(DOWN).lerp(UP, b.glow).multiplyScalar(1.4 + 0.5 * b.glow);
      lamps.setColorAt(i, colour);
    });
    if (lamps.instanceColor) lamps.instanceColor.needsUpdate = true;
  };
  paint();

  return {
    ready,
    update(dt) {
      clock += dt;
      let dirty = false;
      breakers.forEach((b, i) => {
        const want = doing?.seen('use', b.spot.use) ? 1 : 0;
        if (b.k !== want) {
          // (thrown: down fast, with a little past it and back)
          b.k = Math.abs(want - b.k) < 0.002 ? want : b.k + Math.sign(want - b.k) * Math.min(Math.abs(want - b.k), dt / LEVER.time);
          const over = Math.sin(b.k * Math.PI) * 0.12;
          b.lever.rotation.x = LEVER.off + (LEVER.on - LEVER.off) * (b.k * b.k * (3 - 2 * b.k)) + over * want;
        }
        const glow = b.k >= 1 ? 1 : 0;
        if (b.glow !== glow) (b.glow = glow), (dirty = true);
        const ring = rings[i];
        if (!ring) return;
        ring.speed = ease(ring.speed, b.glow ? 0.9 + i * 0.35 : 0, dt, 1.6);
        ring.mesh.rotation.y += ring.speed * dt;
        ring.mesh.rotation.z = ring.tilt + Math.sin(clock * 0.7 + i) * 0.05 * ring.speed;
        ring.material.color.copy(DOWN).multiplyScalar(0.35).lerp(colour.copy(upColour).multiplyScalar(1.9), Math.min(1, ring.speed));
      });
      if (dirty) paint();
      up = ease(up, doing?.done('breakers') ? 1 : 0, dt, 1.2);
      // (down: a slow red breath; up: its bands running, in the station’s green)
      const breath = 0.5 + 0.5 * Math.sin(clock * (1.2 + up * 2.2));
      columnMat.color.copy(DOWN).multiplyScalar(0.3 + 0.25 * breath).lerp(colour.copy(upColour).multiplyScalar(1.5 + 0.5 * breath), up);
      if (bands) bands.offset.y -= dt * (0.02 + up * 0.5);
      poolMat.color.copy(DOWN).multiplyScalar(0.25).lerp(colour.copy(upColour), up);
      poolMat.opacity = 0.35 + 0.5 * up;
    },
    // (a breaker in stays in: the prompt no longer offers it)
    offers: (spot) => !(spot.use.startsWith('breaker-') && doing?.seen('use', spot.use)),
    use(spot) {
      if (!spot.use.startsWith('breaker-')) return undefined;
      if (doing?.seen('use', spot.use)) return false;
      const left = breakers.filter((b) => b.spot.use !== spot.use && !doing?.seen('use', b.spot.use)).length;
      return left ? { say: `${spot.sign} is in · ${left === 1 ? 'One' : 'Two'} to go` } : undefined;
    },
    dispose() {
      gone = true;
      lamps.dispose();
    },
  };
}
