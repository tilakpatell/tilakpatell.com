// Flying through a planet's ring on the universe map: each frame the ship
// flies (scene.js's fly, after its step), every ring near it is asked
// whether the step went through it (ringPass.js's crossing, in the ring's own
// moving frame), and a pass that met something plays: the ring's ice, grit or
// notes knocked off the hull (crash.js's spray, its flakes the ring's own:
// crashFlavour.js's ringFlavour) and a breath of its dust, carried on round
// with the ring as it goes; a rattle of grains on the hull (sounds.js's
// ringSound); the camera's shake and the drag of it, as much as the share of
// the ring met; the music planet's sitar strings plucked; and its line on the
// HUD, now and then.
//
// The rings: the hand-made planets' (planets.js's `rings`: the sitar's, the
// dust Invincible's broken moon is grinding into), read from their meshes
// where the scene last put them, and the generated ones built near the ship
// (expanse.js's rings()), already in the map's frame.
//
// createRingPasses({ map, planets, generated, spray, carry, sound, note, nameOf }) → {
//   step(p0, p1, { dt, clock }) → { id, band, pass, point, u, clock } | null: the step from p0 to p1
//     ([x, y, z], the map's frame); a pass, or null
//   rings() → the rings as step last read them: [{ id, at, normal, inner, outer, band, colours }]
//   last() → the last pass, as step gave it (for the browser check, scripts/ring-crash-check.mjs)
// }
// planets() → the hand-made planets ({ id, rings }); generated() → expanse.js's rings();
// spray(info) and carry(d) are crash.js's; sound(f, { pluck }) the rattle; note(text) the HUD's
// line; nameOf(id) a planet's name; clock is the scene's seconds (scene.js's state.clock).

import * as THREE from 'three';
import { ringFlavour } from './crashFlavour';
import { RING_PASS, alphaAt, crossing, passOf } from './ringPass';
import { RING_WORDS } from './words';

export const RING_SCENE = Object.freeze({
  spray: 0.8, // the spray's size at a pass's whole (a crash's into a planet is about 1.3; the ship is 0.26 long): a note a third of the ship
  least: 0.02, // the least share met that's felt: less is an edge's last wisp, or nothing
  carry: 2.8, // seconds a spray is carried on round with its ring
  say: 12, // seconds before the same ring's line is said again
  near: 1.5, // map units past a ring's outer edge (and the step) it's asked about at all
});

const Z = new THREE.Vector3(0, 0, 1);

export function createRingPasses({ map = null, planets = () => [], generated = () => [], spray = () => {}, carry = () => {}, sound = () => {}, note = () => {}, nameOf = (id) => id } = {}) {
  const last = new Map(); // ring id → its middle as it was last read
  const passed = new Map(); // ring id → when it was last passed (the clock's)
  const said = new Map(); // ring id → when its line was last said
  let carrying = null; // { id, until }
  let lastHit = null;
  const list = [];
  const v = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const mq = new THREE.Quaternion();
  const s = new THREE.Vector3();

  // the hand-made planets' rings, in the map's frame: each mesh's middle, its normal (its own +z) and
  // its radii by how much bigger it's drawn than the map
  const read = () => {
    list.length = 0;
    const mapScale = map ? map.getWorldScale(s).x : 1;
    if (map) map.getWorldQuaternion(mq).invert();
    for (const p of planets()) {
      const rings = p?.rings;
      if (!rings?.length) continue;
      rings.forEach((r, i) => {
        const mesh = r.mesh;
        if (!mesh) return;
        mesh.getWorldPosition(v);
        if (map) map.worldToLocal(v);
        mesh.getWorldQuaternion(q);
        if (map) q.premultiply(mq);
        const n = Z.clone().applyQuaternion(q).normalize();
        const k = mesh.getWorldScale(s).x / mapScale;
        list.push({ id: `${p.id}:${i}`, planet: p.id, at: [v.x, v.y, v.z], normal: [n.x, n.y, n.z], inner: r.inner * k, outer: r.outer * k, band: r.band ?? 'generated', colours: r.colours ?? [], onCross: r.onCross ?? null });
      });
    }
    for (const r of generated() ?? []) list.push({ ...r, band: 'generated', planet: null, onCross: null });
    return list;
  };

  const step = (p0, p1, { dt = 1 / 60, clock = 0 } = {}) => {
    const rings = read();
    const reach = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
    let hit = null;
    for (const ring of rings) {
      const was = last.get(ring.id);
      const prev = was ? { ...ring, at: was } : ring;
      last.set(ring.id, ring.at);
      // (its spray goes on round with it)
      if (carrying?.id === ring.id && was) {
        if (clock < carrying.until) carry([ring.at[0] - was[0], ring.at[1] - was[1], ring.at[2] - was[2]]);
        else carrying = null;
      }
      if (hit) continue;
      const d = Math.hypot(p1[0] - ring.at[0], p1[1] - ring.at[1], p1[2] - ring.at[2]);
      if (d > ring.outer + reach + RING_SCENE.near) continue;
      const c = crossing(p0, p1, prev, ring);
      if (!c) continue;
      if (clock - (passed.get(ring.id) ?? -Infinity) < RING_PASS.again) continue;
      const pass = passOf({ alpha: alphaAt(ring.band, c.u), mu: c.mu, speed: c.step / Math.max(dt, 1e-4) });
      if (pass.f < RING_SCENE.least) continue;
      passed.set(ring.id, clock);
      // (off the face it came out of: the normal, turned to the side it went on to)
      const out = ring.normal.map((x) => x * -c.side);
      // (knocked off by the hull as it went through: its velocity, map units a second)
      const k = 1 / Math.max(dt, 1e-4);
      const velocity = [(p1[0] - p0[0]) * k, (p1[1] - p0[1]) * k, (p1[2] - p0[2]) * k];
      spray({ point: c.point, normal: out, scale: RING_SCENE.spray * (0.5 + pass.spray), flavour: ringFlavour(ring.band, ring.colours), share: Math.max(0.25, pass.f), colour: ring.colours[0] ?? null, velocity });
      carrying = { id: ring.id, until: clock + RING_SCENE.carry };
      ring.onCross?.();
      sound(pass.f, { pluck: ring.band === 'music' });
      if (clock - (said.get(ring.id) ?? -Infinity) > RING_SCENE.say) {
        said.set(ring.id, clock);
        note(ring.band === 'music' ? RING_WORDS.strings : RING_WORDS.through(ring.planet ? nameOf(ring.planet) : null));
      }
      hit = { id: ring.id, band: ring.band, pass, point: c.point, u: c.u, clock };
      lastHit = hit;
    }
    // (rings gone from the list forget where they were: one come back starts again)
    if (last.size > rings.length * 2 + 16) for (const id of [...last.keys()]) if (!rings.some((r) => r.id === id)) last.delete(id);
    return hit;
  };

  return { step, rings: () => list, last: () => lastHit };
}
