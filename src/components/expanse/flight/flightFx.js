// What flying feels like round the ship, apart from the ship: streaks of
// air past the camera as it goes fast (none with reduced motion), and low over
// the ground the dust its wash throws up (spray over water), in the
// ground's own colour, thickest under a hovering ship whose jets push
// straight down; the frame it sets down, a ring of that dust thrown out
// from under it; and on the way down through a planet's cloud, the cloud
// torn off the hull behind it (none where the planet has no cloud deck:
// src/lib/space/descentAir.js, off the planet's Astra profile). Two draws, each one buffer rewritten a frame; nothing is
// made while flying. The numbers are pure (./flightFxRules.js); this draws
// them, relative to the floating origin (`at`).
//
//   createFlightFx(scene, { spec, tier, reduced, rush }) → (rush false: no streaks at any speed)
//     { update(dt, { ship, at, camera, phase, under, water }),
//     dispose() }
//   under: the ground's height under the ship (NaN: not in yet); water: the sea's level or null

import * as THREE from 'three';
import { BURST, DUST, STREAK, VAPOUR, burstOf, dustColourOf, dustRate, puffAlpha, streakLook, vapourRate } from './flightFxRules';
import { descentAir } from '../../../lib/space/descentAir';
import { seeded } from '../../../lib/seeded';

export function createFlightFx(scene, { spec, tier = 'mid', reduced = false, rush = true } = {}) {
  const small = tier === 'low';
  const rnd = seeded((spec?.seed ?? 1) ^ 0x6a09e667);
  const group = new THREE.Group();
  group.name = 'flight-fx';
  scene.add(group);

  // the streaks: in the camera's own frame (the group follows it), flowing toward it
  const nStreaks = small ? STREAK.count / 2 : STREAK.count;
  const streaks = Array.from({ length: nStreaks }, () => ({ x: 0, y: 0, z: 0 }));
  const place = (s, z) => {
    const a = rnd() * Math.PI * 2;
    const r = STREAK.inner + rnd() * (STREAK.outer - STREAK.inner);
    s.x = Math.cos(a) * r;
    s.y = Math.sin(a) * r * 0.7;
    s.z = z;
  };
  for (const s of streaks) place(s, -STREAK.far * rnd());
  const lineAt = new Float32Array(nStreaks * 6);
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(lineAt, 3).setUsage(THREE.DynamicDrawUsage));
  const lineMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, fog: false, blending: THREE.AdditiveBlending });
  const lines = new THREE.LineSegments(lineGeo, lineMat);
  lines.visible = false;
  lines.frustumCulled = false;
  lines.renderOrder = 10;
  const rig = new THREE.Group();
  rig.add(lines);
  group.add(rig);

  // the dust: world places, drawn less the origin
  const nDust = small ? DUST.count / 2 : DUST.count;
  const motes = Array.from({ length: nDust }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: Infinity, life: 1, c: null }));
  const dustAt = new Float32Array(nDust * 3);
  const dustRgba = new Float32Array(nDust * 4);
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustAt, 3).setUsage(THREE.DynamicDrawUsage));
  dustGeo.setAttribute('color', new THREE.BufferAttribute(dustRgba, 4).setUsage(THREE.DynamicDrawUsage));
  // (a mote is a soft round puff, not the point's square)
  const PUFF = 32;
  const puffData = new Uint8Array(PUFF * PUFF * 4);
  for (let y = 0; y < PUFF; y++)
    for (let x = 0; x < PUFF; x++) {
      const o = (y * PUFF + x) * 4;
      puffData.fill(255, o, o + 3);
      puffData[o + 3] = Math.round(255 * puffAlpha((x + 0.5) / PUFF, (y + 0.5) / PUFF));
    }
  const puff = new THREE.DataTexture(puffData, PUFF, PUFF);
  puff.needsUpdate = true;
  const dustMat = new THREE.PointsMaterial({ size: DUST.size, sizeAttenuation: true, vertexColors: true, transparent: true, depthWrite: false, fog: true, map: puff });
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.frustumCulled = false;
  group.add(dust);
  const ground = new THREE.Color(dustColourOf(spec, false));
  const spray = new THREE.Color(dustColourOf(spec, true));
  const vapour = new THREE.Color(VAPOUR.colour);
  const deck = spec?.astra ? descentAir(spec.astra).deck : 0;
  let next = 0;
  let owed = 0;
  let owedVapour = 0;
  let was = null;
  const take = () => {
    const m = motes[next];
    next = (next + 1) % nDust;
    m.age = 0;
    return m;
  };

  return {
    update(dt, { ship, at, camera, phase, under, water }) {
      if (!ship || !camera) return;
      // Reduced motion keeps the wash and dust on the ground, away from the camera.
      const look = streakLook(rush && !reduced && phase === 'fly' ? ship.speed : 0);
      lines.visible = look.opacity > 0;
      if (lines.visible) {
        lineMat.opacity = look.opacity;
        rig.position.copy(camera.position);
        rig.quaternion.copy(camera.quaternion);
        const flow = ship.speed * dt;
        for (let i = 0; i < nStreaks; i++) {
          const s = streaks[i];
          s.z += flow;
          if (s.z > STREAK.near) place(s, -STREAK.far + (s.z - STREAK.near));
          const o = i * 6;
          lineAt[o] = s.x;
          lineAt[o + 1] = s.y;
          lineAt[o + 2] = s.z;
          lineAt[o + 3] = s.x;
          lineAt[o + 4] = s.y;
          lineAt[o + 5] = s.z - look.length;
        }
        lineGeo.attributes.position.needsUpdate = true;
      }

      // dust: new motes under the ship by the wash's rate, each spread out and rising, fading
      const wet = water != null && Number.isFinite(under) && under < water;
      const floor = wet ? water : under;
      const rate = Number.isFinite(floor) ? dustRate({ alt: ship.y - floor, speed: ship.speed, phase }) : 0;
      owed = Math.min(nDust, owed + rate * dt);
      const tint = wet ? spray : ground;
      while (owed >= 1) {
        owed -= 1;
        const m = take();
        m.c = tint;
        const a = rnd() * Math.PI * 2;
        const r = rnd() * DUST.spread;
        m.x = ship.x + Math.cos(a) * r;
        m.z = ship.z + Math.sin(a) * r;
        m.y = floor + 0.4;
        const out = DUST.out * (0.5 + rnd());
        m.vx = Math.cos(a) * out;
        m.vz = Math.sin(a) * out;
        m.vy = DUST.rise * (0.4 + rnd());
        m.life = DUST.life * (0.6 + 0.8 * rnd());
      }
      // (set down: one ring thrown out from under it, low and fast)
      const ring = Number.isFinite(floor) ? Math.min(nDust, burstOf(was, phase)) : 0;
      was = phase;
      for (let i = 0; i < ring; i++) {
        const m = take();
        m.c = tint;
        const a = (i / ring) * Math.PI * 2 + rnd() * 0.2;
        const out = BURST.out * (0.7 + 0.6 * rnd());
        m.x = ship.x + Math.cos(a) * 3;
        m.z = ship.z + Math.sin(a) * 3;
        m.y = floor + 0.5;
        m.vx = Math.cos(a) * out;
        m.vz = Math.sin(a) * out;
        m.vy = BURST.rise * rnd();
        m.life = BURST.life * (0.7 + 0.6 * rnd());
      }
      // (coming down: the cloud torn off the hull is left where it was, the ship gone on)
      owedVapour = Math.min(nDust / 2, owedVapour + vapourRate({ phase, speed: ship.speed, deck }) * dt);
      while (owedVapour >= 1) {
        owedVapour -= 1;
        const m = take();
        m.c = vapour;
        m.x = ship.x + (rnd() - 0.5) * 2 * VAPOUR.spread;
        m.y = ship.y + (rnd() - 0.5) * VAPOUR.spread;
        m.z = ship.z + (rnd() - 0.5) * 2 * VAPOUR.spread;
        m.vx = m.vz = 0;
        m.vy = 1.5 * rnd();
        m.life = VAPOUR.life * (0.6 + 0.8 * rnd());
      }
      for (let i = 0; i < nDust; i++) {
        const m = motes[i];
        const o3 = i * 3;
        const o4 = i * 4;
        if (m.age >= m.life) {
          dustRgba[o4 + 3] = 0;
          continue;
        }
        m.age += dt;
        const drag = Math.exp(-DUST.drag * dt);
        m.vx *= drag;
        m.vz *= drag;
        m.vy *= drag;
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        m.z += m.vz * dt;
        dustAt[o3] = m.x - at[0];
        dustAt[o3 + 1] = m.y - at[1];
        dustAt[o3 + 2] = m.z - at[2];
        const k = m.age / m.life;
        const c = m.c ?? tint;
        dustRgba[o4] = c.r;
        dustRgba[o4 + 1] = c.g;
        dustRgba[o4 + 2] = c.b;
        dustRgba[o4 + 3] = (c === vapour ? VAPOUR.alpha : DUST.alpha) * Math.sin(Math.PI * Math.min(1, k));
      }
      dustGeo.attributes.position.needsUpdate = true;
      dustGeo.attributes.color.needsUpdate = true;
    },
    dispose() {
      group.removeFromParent();
      lineGeo.dispose();
      lineMat.dispose();
      dustGeo.dispose();
      dustMat.dispose();
      puff.dispose();
    },
  };
}
