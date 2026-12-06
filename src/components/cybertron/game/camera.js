// The chase camera of Cybertron's world: behind and above whoever you play,
// a little to the side so he isn't in the way of the aim, pulled in short
// of any wall between and never through the floor or a ceiling; wider as a
// truck picks up speed; and out of his own eyes (V, lib/viewMode), blended
// from behind him to his optics, where he isn't drawn. The hero's light
// rides over its shoulder.
//
//   blocked(world, x0, y0, z0, x1, y1, z1) → how far along the line from the
//       player to the camera it can go clear of walls, 0.15 to 1 (pure, tested)
//   createCamera({ camera, feel, knocks, heroLight, root }) → { cam, place(sim, view, dt) }
//       `cam`: where it is and looks ({ pos, look, fov, k: how far into his eyes })

import * as THREE from 'three';
import { ROBOT } from './rules';
import { easeView, eyesPose, hidden, mixPose } from '../../../lib/viewMode';

export const CAM = {
  robot: { dist: 21, height: 9, look: 7.5, side: 2.6, fov: 58 },
  vehicle: { dist: 25, height: 8.5, look: 3, side: 0, fov: 64 },
};
// (hand: out of his own eyes (V): how high his optics are, and the cab's
// seat as a truck, each a little ahead so nothing of him is in the way)
const EYES = { robot: { up: ROBOT.height - 0.9, ahead: 0.8 }, vehicle: { up: 3.1, ahead: 1.6 } };

export function blocked(world, x0, y0, z0, x1, y1, z1) {
  // how far along the line from the player to the camera it can go clear of walls
  const steps = 14;
  for (let k = 1; k <= steps; k++) {
    const f = k / steps;
    const x = x0 + (x1 - x0) * f;
    const y = y0 + (y1 - y0) * f;
    const z = z0 + (z1 - z0) * f;
    for (const s of world.near(x, z, 1.5)) {
      if (y > s.top + 1 || y < (s.base ?? 0) - 1) continue;
      const inside =
        s.kind === 'circle'
          ? Math.hypot(x - s.x, z - s.z) < s.r + 1.5
          : (() => {
              const dx = x - s.x;
              const dz = z - s.z;
              const lx = dx * s.c - dz * s.s;
              const lz = dx * s.s + dz * s.c;
              return Math.abs(lx) < s.hw + 1.5 && Math.abs(lz) < s.hd + 1.5;
            })();
      if (inside) return Math.max(0.15, (k - 1) / steps);
    }
  }
  return 1;
}

export function createCamera({ camera, feel, knocks, heroLight, root }) {
  const cam = { pos: new THREE.Vector3(0, 20, -30), look: new THREE.Vector3(), fov: CAM.robot.fov, ready: false, k: 0 };
  const want = new THREE.Vector3();
  const lookAt = new THREE.Vector3();
  const place = (sim, view, dt) => {
    const p = sim.player;
    const c = p.mode === 'vehicle' && !p.shifting ? CAM.vehicle : CAM.robot;
    const zoom = view.zoom ?? 1;
    const fx = Math.sin(view.yaw);
    const fz = Math.cos(view.yaw);
    const cp = Math.cos(view.pitch);
    const sp = Math.sin(view.pitch);
    const dist = c.dist * zoom;
    // behind and above, a little to the side so the robot isn't in the way of the aim
    const rx = -fz;
    const rz = fx;
    want.set(p.x - fx * cp * dist + rx * c.side, p.y + c.height * zoom + sp * dist * 0.9, p.z - fz * cp * dist + rz * c.side);
    lookAt.set(p.x + fx * 12 + rx * c.side * 0.6, p.y + c.look + sp * 10, p.z + fz * 12 + rz * c.side * 0.6);
    // pulled in short of any wall between, and never through the floor or a ceiling
    const k = blocked(sim.world, p.x, p.y + c.look, p.z, want.x, want.y, want.z);
    want.set(p.x + (want.x - p.x) * k, p.y + c.look + (want.y - p.y - c.look) * k, p.z + (want.z - p.z) * k);
    want.y = Math.max(want.y, sim.world.floorAt(want.x, want.z, want.y + 2, 4) + 1.5);
    if (sim.world.ceiling < Infinity) want.y = Math.min(want.y, sim.world.ceiling - 2);
    const ease = cam.ready ? 1 - Math.exp(-dt * 10) : 1;
    cam.pos.lerp(want, ease);
    cam.look.lerp(lookAt, ease);
    cam.ready = true;
    const speedFov = p.mode === 'vehicle' ? Math.min(10, Math.abs(p.speed) * 0.18) : 0;
    cam.fov += (c.fov + speedFov - cam.fov) * Math.min(1, dt * 4);
    // out of his own eyes (V, lib/viewMode): the blend from behind him to
    // his optics, where he isn't drawn; while he changes it steps back out
    // to watch (the aim is the shots' own: sim's aimPitch)
    cam.k = easeView(cam.k, Boolean(view.first) && !(p.shifting > 0), dt);
    root.visible = !hidden(cam.k);
    if (cam.k > 0) {
      const e = p.mode === 'vehicle' ? EYES.vehicle : EYES.robot;
      const eyes = eyesPose([p.x, p.y + e.up, p.z], view.yaw, view.pitch + 0.08, { ahead: e.ahead, reach: 12 });
      const at = mixPose({ pos: cam.pos.toArray(), look: cam.look.toArray() }, eyes, cam.k);
      camera.position.fromArray(at.pos);
      camera.lookAt(at.look[0], at.look[1], at.look[2]);
    } else {
      camera.position.copy(cam.pos);
      camera.lookAt(cam.look);
    }
    if (heroLight) {
      heroLight.position.copy(cam.pos).lerp(root.position, 0.55);
      heroLight.position.y += 5;
      heroLight.intensity = sim.area.look?.hero ?? 260;
    }
    // (a jolt: hits taken, rams, Decepticons going up close by)
    knocks.update(dt);
    feel.setBaseFov(cam.fov);
    feel.update(dt, camera);
    if (Math.abs(camera.fov - cam.fov) > 0.01) {
      camera.fov = cam.fov;
      camera.updateProjectionMatrix();
    }
  };
  return { cam, place };
}
