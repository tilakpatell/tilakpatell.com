/* global window */
// Whether the band's dust reads as dust (scripts/cargo-check-steps.mjs's ring step calls it): by parallax, the cue
// that tells a mote from a star. Two frames, the ship moved `step` along the ring between them and its turn held, so
// a star at infinity moves under a pixel; the lit motes near the hull (within a quarter of the screen's height of it)
// and not behind it (a ray from the camera to the mote meets the hull first) are counted, and how far each moved on
// the screen. Then a picture of the two frames side by side, each counted mote's motion a line from its first place.
//
// parallaxOf(page, { debug, frames, sharp, step, out }) → { near, moved, least, stars, lines, trailOff, trails } | null
//   trailOff: the most a counted mote's trail (the dust's uniform, its shader's sums) is off the way back along its motion
//   moved: the counted motes that moved MOVE px or more; stars: the most a point at infinity ahead moved, in px
// atSpeed(page, { path, seconds }) → the ship's speed as the plain picture at speed is taken (the throttle held, W)

import { writeFile } from 'node:fs/promises';

export const MOVE = 8;

// (each lit mote's place in the world and on the screen, whether the hull hides it, the hull's place, and where a
// point at infinity straight ahead falls)
const read = (page, debug, world) =>
  debug(
    page,
    (world) => {
      const d = window.__universeDebug;
      const T = d.THREE;
      const dust = d.scene.getObjectByName('cargo-dust');
      if (!dust?.visible) return null;
      dust.updateMatrixWorld(true);
      d.camera.updateMatrixWorld(true);
      const W = window.innerWidth;
      const H = window.innerHeight;
      const px = (v) => [((v.x + 1) / 2) * W, ((1 - v.y) / 2) * H];
      const cam = d.camera.getWorldPosition(new T.Vector3());
      const s = d.state.ship;
      const hull = px(dust.parent.localToWorld(new T.Vector3(s.x, s.y, s.z)).project(d.camera));
      const pos = dust.geometry.attributes.position;
      const col = dust.geometry.attributes.color;
      const lit = (i) => (col.itemSize === 4 ? col.getW(i) : col.getX(i) + col.getY(i) + col.getZ(i)) > 0;
      const places = world ?? Array.from({ length: pos.count }, (_, i) => (lit(i) ? new T.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(dust.matrixWorld).toArray() : null));
      const hullMeshes = [];
      d.state.model?.group?.traverse((o) => o.isMesh && o.visible && hullMeshes.push(o));
      const ray = new T.Raycaster();
      const out = places.map((w) => {
        if (!w) return null;
        const p = new T.Vector3(...w);
        const v = p.clone().project(d.camera);
        if (v.z >= 1 || Math.abs(v.x) >= 1 || Math.abs(v.y) >= 1) return { on: false };
        ray.set(cam, p.clone().sub(cam).normalize());
        ray.far = cam.distanceTo(p);
        const behind = hullMeshes.length > 0 && ray.intersectObjects(hullMeshes, false).length > 0;
        const [x, y] = px(v);
        return { on: true, x, y, behind, fromHull: Math.hypot(x - hull[0], y - hull[1]) / H };
      });
      const ahead = new T.Vector3(0, 0, -1).applyQuaternion(d.camera.getWorldQuaternion(new T.Quaternion())).multiplyScalar(1e7).add(cam);
      return { places, out, hull, sky: px(ahead.project(d.camera)), W, H, hullMeshes: hullMeshes.length };
    },
    world,
  );

// (on along the ship's nose by `step`, its turn held: the heading and pitch as they are)
const moveOn = (page, debug, step) =>
  debug(
    page,
    (step) => {
      const d = window.__universeDebug;
      const s = d.state.ship;
      const f = new d.THREE.Vector3(0, 0, -1).applyEuler(new d.THREE.Euler(s.pitch ?? 0, s.heading ?? 0, 0, 'YXZ'));
      d.teleport(s.x + f.x * step, s.y + f.y * step, s.z + f.z * step, s.heading, s.pitch ?? 0);
    },
    step,
  );

export async function parallaxOf(page, { debug, frames, sharp, step = 2, out = null }) {
  await frames(page, 3);
  const a = await read(page, debug, null);
  if (!a) return null;
  const shotA = await page.screenshot();
  // (the trail's velocity as the shader is handed it, caught as the ship moves: the dust's own uniform, the map's frame)
  await debug(page, () => {
    const dust = window.__universeDebug.scene.getObjectByName('cargo-dust');
    const u = dust.material.uniforms;
    window.__trail = null;
    if (!u?.uVel) return;
    const was = dust.onBeforeRender;
    dust.onBeforeRender = (...args) => {
      was.apply(dust, args);
      if (u.uVel.value.length() > 0 && !window.__trail) window.__trail = u.uVel.value.toArray();
    };
  });
  await moveOn(page, debug, step);
  await page.waitForTimeout(600);
  await frames(page, 4);
  const b = await read(page, debug, a.places);
  const shotB = await page.screenshot();
  const lines = [];
  let near = 0;
  let moved = 0;
  const off = []; // (each counted mote's trail off the way back along its motion, in degrees)
  for (let i = 0; i < a.out.length; i++) {
    const p = a.out[i];
    const q = b.out[i];
    if (!p?.on || p.behind || p.fromHull > 0.25) continue;
    near++;
    const by = q?.on ? Math.hypot(q.x - p.x, q.y - p.y) : Infinity;
    if (by >= MOVE) moved++;
    if (q?.on) lines.push([p.x, p.y, q.x, q.y, Math.round(by)]);
  }
  const stars = +Math.hypot(b.sky[0] - a.sky[0], b.sky[1] - a.sky[1]).toFixed(2);
  // (the trail against a small move, a quarter of a unit on, so each counted mote stays on the screen: its trail by the
  // shader's own sums, with the velocity the dust was handed for that move and that frame's matrices, must run back
  // along the way it moved)
  const b2 = await read(page, debug, null); // (the motes as they are now, before the small move)
  await debug(page, () => (window.__trail = null));
  await moveOn(page, debug, 0.25);
  await page.waitForTimeout(600);
  await frames(page, 4);
  const c = await read(page, debug, b2.places);
  // (each mote's trail by the shader's own sums, trailOnScreen, with the caught velocity and the frame's own matrices)
  const trails = await debug(
    page,
    async (places) => {
      const d = window.__universeDebug;
      const v = window.__trail;
      if (!v) return null;
      const { trailOnScreen } = await import('/src/components/universe/cargo/draw.js');
      const dust = d.scene.getObjectByName('cargo-dust');
      const mv = new d.THREE.Matrix4().multiplyMatrices(d.camera.matrixWorldInverse, dust.matrixWorld);
      const inv = new d.THREE.Matrix4().copy(dust.matrixWorld).invert();
      const half = [window.innerWidth / 2, window.innerHeight / 2];
      return places.map((w) => (w ? trailOnScreen(mv, d.camera.projectionMatrix, new d.THREE.Vector3(...w).applyMatrix4(inv).toArray(), v, half) : null));
    },
    b2.places,
  );
  for (let i = 0; i < b2.out.length; i++) {
    const q = b2.out[i];
    const r = c.out[i];
    const t = trails?.[i];
    if (!q?.on || q.behind || q.fromHull > 0.25 || !r?.on || !t) continue; // (near the hull and not behind it, as the move starts)
    const m = [r.x - q.x, -(r.y - q.y)]; // (the motion in y-up pixels, as the trail is)
    if (Math.hypot(...m) < 1) continue;
    const cos = -(t[0] * m[0] + t[1] * m[1]) / (Math.hypot(...t) * Math.hypot(...m));
    off.push((Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI);
  }
  if (out) {
    const { width: W, height: H } = await sharp(shotA).metadata();
    const svg = (dx) =>
      lines
        .map(([x0, y0, x1, y1]) => `<line x1="${x0 + dx}" y1="${y0}" x2="${x1 + dx}" y2="${y1}" stroke="#33e0ff" stroke-width="2"/><circle cx="${x0 + dx}" cy="${y0}" r="5" fill="none" stroke="#33e0ff" stroke-width="1.5"/>`)
        .join('');
    const overlay = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W * 2}" height="${H}">${svg(0)}${svg(W)}</svg>`);
    const both = await sharp({ create: { width: W * 2, height: H, channels: 3, background: '#000' } })
      .composite([
        { input: shotA, left: 0, top: 0 },
        { input: shotB, left: W, top: 0 },
        { input: overlay, left: 0, top: 0 },
      ])
      .jpeg({ quality: 82 })
      .toBuffer();
    await writeFile(out, both);
  }
  return { near, moved, least: lines.length ? Math.min(...lines.map((l) => l[4])) : null, stars, lines: lines.length, hull: a.hullMeshes, trailOff: off.length ? +Math.max(...off).toFixed(1) : null, trails: off.length };
}

// a plain frame at speed, unmarked: the ship flown on a few seconds, the throttle held, the picture taken while it
// moves (the dust's trail is the ship's motion on the screen)
export async function atSpeed(page, { path, seconds = 8 }) {
  await page.keyboard.down('w');
  await page.waitForTimeout(seconds * 1000); // (software GL runs the game's clock slow: the ship takes its time to speed up)
  const speed = await page.evaluate(() => +(window.__universeDebug.state.ship.speed ?? 0).toFixed(1));
  await page.screenshot({ path, type: 'jpeg', quality: 85 });
  await page.keyboard.up('w');
  return speed;
}
