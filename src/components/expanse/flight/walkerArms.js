// The portal gun at work on the planet flight's walk (./walker.js holds the
// gun; this draws what comes out of it): a shot, a green bolt from the
// muzzle to wherever its line meets the ground, and the portal that opens
// there (Rick's own, the site's one portal: lib/three/rickPortal.js, lighting
// the ground round it green), standing on the ground and facing back the way
// the shot came, to be walked into (./module.js: through it is the way back to the parked ship);
// and the harvest, a beam from the muzzle to the ground ahead with the
// planet's stuff drawn up it, while the page stows what it gave
// (pages/Fly.jsx's H). The bolt and the beam are light themselves, and each
// has a point light that lights what's round it; everything is placed at its
// spot less the flight's floating origin.
//
//   ARMS: the bolt's pace and reach, the portal's size and life, the beam's length and time
//   landOf(from, dir, floor, { reach, step }) → [x, y, z]: where a line from `from` along `dir`
//     first goes under the ground (floor(x, z) → metres), or its end at `reach`, set on the ground
//   opening(age, life) → 0…1: how open a portal is at `age` seconds of `life`
// Everyone else's weapon comes out here too (lib/arms/carry.js): a bolt in its
// colour that flashes where it lands and opens nothing; a blade's cut, a flash
// of its colour at the blade; Artoo's arc, a line of light to the ground at its
// reach (universe/footArc.js). Only Rick's portal gun opens a portal.
//
//   createWalkerArms(root, { footing }) → { shoot(from, dir, { kind, colour, melee, reach }?), harvest(), harvesting,
//     step(dt, at, muzzle), portal() → { x, z } | null, close(), dispose() }

import * as THREE from 'three';
import { PORTAL_PAD, portalDiscMaterial } from '../../../lib/three/portalFx';
import { createFootArc } from '../../universe/shared/arms';

export const ARMS = { speed: 70, reach: 80, portalR: 1.05, portalLife: 14, opens: 0.35, enter: 0.9, beam: 0.9, ahead: 3.2 };
const GREEN = '#58ff3a';
// the light a portal throws, and the harvest's beam (candela: enough to green the ground a few metres round in daylight)
const GLOW = 48;
const SPARK = 14;
// a bolt's landing or a blade's cut: the flash's light (candela) and how long it lasts (s)
const HIT = 30;
const FLASH = 0.16;

export function landOf(from, dir, floor, { reach = ARMS.reach, step = 0.5 } = {}) {
  let last = [...from];
  for (let d = step; d <= reach; d += step) {
    const p = [from[0] + dir[0] * d, from[1] + dir[1] * d, from[2] + dir[2] * d];
    const g = floor(p[0], p[2]);
    if (p[1] <= g) return [p[0], g, p[2]];
    last = p;
  }
  return [last[0], floor(last[0], last[2]), last[2]];
}

// open in ARMS.opens seconds, shut in as long at its life's end
export const opening = (age, life = ARMS.portalLife) => Math.max(0, Math.min(1, age / ARMS.opens, (life - age) / ARMS.opens));

export function createWalkerArms(root, { footing }) {
  const holder = new THREE.Group();
  holder.name = 'flight-walker-arms';
  root.add(holder);
  const owned = [];
  const keep = (o) => (owned.push(o), o);
  const lit = (extra) => keep(new THREE.MeshBasicMaterial({ color: GREEN, toneMapped: false, transparent: true, depthWrite: false, ...extra }));

  // the bolt
  const bolt = new THREE.Mesh(keep(new THREE.SphereGeometry(0.09, 16, 10)), lit({ blending: THREE.AdditiveBlending }));
  bolt.scale.set(1, 1, 5);
  bolt.visible = false;
  // the portal: Rick's, the one every portal on the site is (lib/three/rickPortal.js, through the
  // disc portalFx.js draws), an oval a little taller than wide, and the green light it throws
  // on the ground and whoever stands by it
  const disc = keep(portalDiscMaterial());
  disc.uniforms.seed.value = 2.3;
  const gate = new THREE.Mesh(keep(new THREE.CircleGeometry(0.5, 72)), disc); // (round, so its haze ends in a halo, not the plane's corners)
  gate.scale.set(ARMS.portalR * 2 * PORTAL_PAD * 0.88, ARMS.portalR * 2 * PORTAL_PAD, 1);
  gate.renderOrder = 4;
  gate.frustumCulled = false;
  gate.visible = false;
  // (both lights are in the scene from the start, dark: a light added later would recompile every shader lit)
  const glow = new THREE.PointLight('#6dff3a', 0, 16, 2);
  const spark = new THREE.PointLight('#8dff5a', 0, 5, 2);
  // where a bolt lands or a blade cuts: a flash of its colour, gone in FLASH seconds
  const hit = new THREE.PointLight('#ffffff', 0, 7, 2);
  // the harvest: the beam, and what it draws up
  const beam = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.11, 0.014, 1, 20, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5)), lit({ blending: THREE.AdditiveBlending, opacity: 0.22 })); // (narrow at the muzzle, wider where it meets the ground)
  beam.visible = false;
  const moteGeo = keep(new THREE.IcosahedronGeometry(0.022, 1));
  const moteMat = lit({ color: '#9dff6a' });
  const motes = Array.from({ length: 10 }, (_, i) => {
    const o = new THREE.Mesh(moteGeo, moteMat);
    o.visible = false;
    o.userData.phase = i / 10;
    o.userData.off = [Math.sin(i * 2.4) * 0.5, Math.cos(i * 1.7) * 0.5];
    return o;
  });
  holder.add(bolt, gate, beam, ...motes, glow, spark, hit);
  // (Artoo's arc, last among the holder's)
  const arc = createFootArc(holder);

  let shot = null; // { p, dir, to, left, portal }
  let flash = null; // { at, left }
  let open = null; // { at, n, age }
  let reap = 0; // seconds of the harvest left
  let clock = 0;
  const _to = new THREE.Vector3();

  return {
    get harvesting() {
      return reap > 0;
    },
    shoot(from, dir, { kind = 'portal', colour = GREEN, melee = false, reach = null } = {}) {
      hit.color.set(colour);
      if (melee) {
        // (a cut: the flash at the blade; an arc: its line out to the ground at its reach, the flash there)
        const far = kind === 'arc' ? landOf(from, dir, footing.floor, { reach: reach ?? 4 }) : [from[0] + dir[0] * 0.6, from[1] + dir[1] * 0.6, from[2] + dir[2] * 0.6];
        if (kind === 'arc') arc.fire(new THREE.Vector3(...from), new THREE.Vector3(...far), colour);
        flash = { at: far, left: FLASH, at0: null };
        return;
      }
      const to = landOf(from, dir, footing.floor);
      bolt.material.color.set(colour);
      shot = { p: [...from], dir: [...dir], to, left: Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]), portal: kind === 'portal' };
    },
    harvest() {
      reap = ARMS.beam;
    },
    portal: () => (open && opening(open.age) >= 1 ? { x: open.at[0], z: open.at[2] } : null),
    close() {
      if (open) open.age = Math.max(open.age, ARMS.portalLife - ARMS.opens);
    },
    step(dt, at, muzzle = null) {
      clock += dt;
      if (shot) {
        const go = Math.min(shot.left, ARMS.speed * dt);
        shot.left -= go;
        for (let i = 0; i < 3; i++) shot.p[i] += shot.dir[i] * go;
        bolt.visible = true;
        bolt.position.set(shot.p[0] - at[0], shot.p[1] - at[1], shot.p[2] - at[2]);
        bolt.lookAt(_to.set(shot.p[0] + shot.dir[0] - at[0], shot.p[1] + shot.dir[1] - at[1], shot.p[2] + shot.dir[2] - at[2]));
        if (shot.left <= 1e-6) {
          // (the portal: on the ground there, facing back along the shot's line over the ground; any other
          // bolt flashes where it lands and that is all)
          const flat = Math.hypot(shot.dir[0], shot.dir[2]) || 1;
          if (shot.portal) open = { at: [shot.to[0], shot.to[1] + ARMS.portalR + 0.12, shot.to[2]], n: [-shot.dir[0] / flat, 0, -shot.dir[2] / flat], age: 0 };
          else flash = { at: [shot.to[0], shot.to[1] + 0.3, shot.to[2]], left: FLASH };
          shot = null;
          bolt.visible = false;
        }
      }
      if (open) {
        open.age += dt;
        const k = opening(open.age);
        const shutting = open.age > ARMS.portalLife / 2;
        gate.visible = k > 0;
        gate.position.set(open.at[0] - at[0], open.at[1] - at[1], open.at[2] - at[2]);
        gate.lookAt(_to.set(open.at[0] + open.n[0] - at[0], open.at[1] - at[1], open.at[2] + open.n[2] - at[2]));
        disc.uniforms.t.value = clock;
        disc.uniforms.open.value = k;
        disc.uniforms.flash.value = shutting ? 1 - k : 0;
        // (its light, a little toward the shooter's side of it, flickering as its face churns)
        glow.position.set(open.at[0] + open.n[0] * 0.5 - at[0], open.at[1] - at[1], open.at[2] + open.n[2] * 0.5 - at[2]);
        glow.intensity = k * (GLOW + Math.sin(clock * 9) * GLOW * 0.08);
        if (open.age >= ARMS.portalLife) {
          open = null;
          gate.visible = false;
          glow.intensity = 0;
        }
      }
      arc.step(dt);
      if (flash) {
        flash.left -= dt;
        hit.position.set(flash.at[0] - at[0], flash.at[1] - at[1], flash.at[2] - at[2]);
        hit.intensity = flash.left > 0 ? HIT * (flash.left / FLASH) : 0;
        if (flash.left <= 0) flash = null;
      }
      const on = reap > 0 && Boolean(muzzle);
      reap = Math.max(0, reap - dt);
      beam.visible = on;
      spark.intensity = on ? SPARK + Math.sin(clock * 31) * SPARK * 0.2 : 0;
      for (const o of motes) o.visible = on;
      if (on) {
        const m = [muzzle.from[0] - at[0], muzzle.from[1] - at[1], muzzle.from[2] - at[2]];
        const gx = muzzle.from[0] + muzzle.flat[0] * ARMS.ahead;
        const gz = muzzle.from[2] + muzzle.flat[1] * ARMS.ahead;
        const g = [gx - at[0], footing.floor(gx, gz) - at[1], gz - at[2]];
        beam.position.set(...m);
        spark.position.set((m[0] + g[0]) / 2, (m[1] + g[1]) / 2 + 0.2, (m[2] + g[2]) / 2);
        beam.lookAt(_to.set(...g));
        beam.scale.set(1, 1, Math.hypot(g[0] - m[0], g[1] - m[1], g[2] - m[2]));
        beam.material.opacity = 0.2 + Math.sin(clock * 40) * 0.07;
        for (const o of motes) {
          // (each from the ground to the muzzle, over and over, a little apart from the next)
          const t = (clock * 1.8 + o.userData.phase) % 1;
          const wide = (1 - t) * 0.22;
          o.position.set(g[0] + (m[0] - g[0]) * t + o.userData.off[0] * wide, g[1] + (m[1] - g[1]) * t + Math.sin(t * Math.PI) * 0.06, g[2] + (m[2] - g[2]) * t + o.userData.off[1] * wide);
          o.scale.setScalar(1.2 - t);
        }
      }
    },
    dispose() {
      arc.dispose();
      holder.removeFromParent();
      for (const o of owned) o.dispose?.();
    },
  };
}
