// The Falcon's inside, built: the plan's rooms (./falcon.js) in the hold's own kit and scans (falcon/hold/kit.js and
// materials.js, the Shipyard explorer's), so the corridors, the core and its ladder, the gun wells, the bunks and the
// ramp's bay are the same plating, padding and lamps as the explorer's hold; the explorer's dejarik table and
// engineering station stood in the hold; its modelled cabin (falcon/cockpit.js's buildCabin, four seats) at the
// tunnel's end. One mesh a finish (the kit's batches), so the whole inside is a few dozen draws.
//
//   buildInside({ tier }) → Promise<{ root, lamps, sun, glass, solids, dispose }>
//     root: a THREE.Scene holding it, in the ship's frame (falcon.js's metres), for the picture to join
//     lamps: its point lights (the practicals: ceiling strips, the hold's lamp, the wells' and the cockpit's)
//     sun: a directional light standing for the star through the canopy and the wells' domes (its direction set by
//       the flight, aboard.js), the picture's one key
//     glass: the canopy's and the domes' panes (they let the key through: no shadow from them)
//     solids: what the built furniture adds for the walker (walker.js's { box }), measured from what was built
// Lamps are fewer on Low and Mid (every third strip lit, the rest glowing alone): the same picture, cheaper.
//
// Its light, by source (GRAPHICS.md, "light comes from the scene"): the ceiling strips a warm tungsten (TUNGSTEN,
// about 3,000 K) and the hold's ceiling and wall lamps (the dejarik board throws no light of its own: table.js draws
// no game on it, and a game is a piece of its own, lit by what it projects); the deck's own bounce under four of the
// lamps, the core's, the bunks' and the two gun wells' (./rooms/bounce.js), so their shade holds paint and padding
// without an ambient; and, as the room is first drawn, the room taken as its own reflection (./rooms/reflect.js):
// the hold's for the decks, the cockpit's for the cabin, so a rail, a ram, a ring or the canopy's frame shows the
// lamps and the lit panels round it.
//
// Which carries the floor's light back up, where: the room's cube, as each finish's envMap, adds its blurred light to
// every lit finish everywhere (so a little of the bounce is in it, taken from one point in the hold for all the
// decks: a point over plain deck plate, at eye height, with nothing coloured under it, so no room wears another's
// colour); the bounces (bounceOf) add the strong, local share under their four lamps, where the cube's one point
// cannot see; the lamps' own fall-off (illuminate's decay) is three's for a lamp and carries none of it.
//
//   reflect(renderer) → whether its probes are worn (once, a black cube each; falconWalk.js calls it as the inside is
//     built, before it is shown); mirror() → whether they are taken (once; falconWalk.js calls it on the first frame aboard)
import * as THREE from 'three';
import { createKit, H } from '../../falcon/hold/kit.js';
import { loadMaterials } from '../../falcon/hold/materials.js';
import { fittings } from '../../falcon/hold/fittings.js';
import { buildTable } from '../../falcon/hold/table.js';
import { buildStation } from '../../falcon/hold/station.js';
import { buildCabin } from '../../falcon/cockpit.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FALCON, PARTS, RING } from './falcon';
import { finishRoom } from './rooms/finish';
import { airOf } from './rooms/air';
import { bounceOf } from './rooms/bounce';
import { roomProbe } from './rooms/reflect';
import { bakeStationAO, withAO } from '../stationFinish';
import { teachFinish } from '../../../lib/three/light/finish';
import { liftFor } from '../../../lib/three/light/aoBake';

const rooms = new Map(FALCON.rooms.map((r) => [r.id, r]));
// the ceiling strips' tungsten (about 3,000 K), and the deck plate's albedo under them (the iron scan, tinted): what a
// floor's bounce takes its colour and its share from
export const TUNGSTEN = 0xffcf9c;
const DECK_ALBEDO = [0.3, 0.29, 0.27];
// where the decks' reflection is taken: eye height in the hold, over plain deck plate (the table's couch runs to x 4.4,
// its amber lamp hangs at z -5.2, the cool one at x 1.6), so what lies under it is grey plate and nothing coloured
export const HOLD_PROBE = Object.freeze([5.6, 1.55, -8.6]);
const box = (r) => ({ x0: r.x - r.w / 2, x1: r.x + r.w / 2, z0: r.z - r.d / 2, z1: r.z + r.d / 2 });
// a door's gap on a wall: [from, to] along the wall, for the walls that run along `axis` at `at`
const gapsOn = (roomId, axis, at) =>
  FALCON.doors.filter((d) => (d.a === roomId || d.b === roomId) && d.axis === axis && Math.abs((axis === 'x' ? d.z : d.x) - at) < 0.06).map((d) => [(axis === 'x' ? d.x : d.z) - d.w / 2, (axis === 'x' ? d.x : d.z) + d.w / 2, d.h]);
// the runs of a wall from a to b with the gaps cut out
const runs = (a, b, gaps) => {
  const out = [];
  let from = a;
  for (const [g0, g1, h] of [...gaps].sort((p, q) => p[0] - q[0])) {
    if (g0 > from) out.push({ a: from, b: g0 });
    out.push({ a: g0, b: g1, over: h });
    from = Math.max(from, g1);
  }
  if (from < b) out.push({ a: from, b });
  return out;
};

export async function buildInside({ tier = 'high' } = {}) {
  const k = createKit({ bake: false });
  const m = await loadMaterials(k);
  const fit = fittings(k, m);
  const cheap = tier === 'low' || tier === 'mid';
  const strip = k.glow(0xffd8b0, 1.1); // (the ceiling strips: lit, not a bloom of their own)
  const { at, box: slab, soft, cyl, ring, illuminate, halo } = k;
  let lampN = 0;
  const lamp = (x, y, z, colour, power, reach) => {
    // (every strip glows; on Low and Mid every third one lights the room as well)
    if (!cheap || lampN++ % 3 === 0) illuminate(x, y, z, colour, cheap ? power * 2.2 : power, cheap ? reach * 1.4 : reach);
  };
  // the deck's bounce under a lamp (every tier: one light a room, where the shade is deepest)
  const bounces = [];
  const bounce = (x, y, z, colour, power, reach, floor, albedo = DECK_ALBEDO) => {
    const c = new THREE.Color(colour);
    const b = bounceOf({ at: [x, y, z], colour: [c.r, c.g, c.b], power, reach }, { floor, albedo });
    const l = new THREE.PointLight(new THREE.Color(...b.colour), b.power, b.reach, b.decay);
    l.position.set(...b.at);
    l.userData.bounce = true;
    bounces.push(l);
  };

  // a straight run of corridor wall from (x0, z0) to (x1, z1), the room on its `side` (+1: left of the run), with
  // padding between ribs, a conduit along it and the deck's edge trim; doorways framed and left open
  const wall = (x0, z0, x1, z1, h, gaps = []) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const yaw = Math.atan2(-(z1 - z0), x1 - x0);
    for (const run of runs(0, len, gaps)) {
      const mid = (run.a + run.b) / 2;
      const w = run.b - run.a;
      at(x0 + ((x1 - x0) * mid) / len, 0, z0 + ((z1 - z0) * mid) / len, yaw, () => {
        if (run.over != null) {
          // the doorway: a lintel over it and a frame round it
          slab(m.graphite, 0, (run.over + h) / 2, 0, w, h - run.over, 0.12);
          for (const s of [-1, 1]) slab(m.steel, (s * w) / 2, run.over / 2, 0, 0.06, run.over, 0.16);
          slab(m.steel, 0, run.over, 0, w, 0.05, 0.16);
          return;
        }
        // (the room is on the wall's +z: its face at z = 0, what is on it in front)
        slab(m.shell, 0, h / 2, -0.04, w, h, 0.08);
        // padded panels between ribs, the films' quilted lining, a kick plate under them and conduits over
        const n = Math.max(1, Math.round(w / 0.62));
        for (let i = 0; i < n; i++) {
          const u = -w / 2 + (i + 0.5) * (w / n);
          soft(m.putty, u, 1.0, 0.04, w / n - 0.1, 0.5, 0.07, 0.03);
          soft(m.tan, u, 0.55, 0.035, w / n - 0.1, 0.36, 0.06, 0.03);
          slab(m.graphite, u + w / n / 2, h / 2, 0.045, 0.06, h, 0.09);
        }
        slab(m.steel, 0, 0.09, 0.025, w, 0.18, 0.05);
        slab(m.graphite, 0, 1.4, 0.05, w, 0.06, 0.1);
        cyl(m.bronze, 0, 1.62, 0.09, 0.025, w, 0, H);
        cyl(m.steel, 0, 1.7, 0.08, 0.018, w, 0, H);
        cyl(m.graphite, 0, 1.78, 0.1, 0.035, w, 0, H);
      });
    }
  };
  // a floor of deck plates with its grille strip, and a ceiling with a lit strip down the middle
  const floorAndCeiling = (b, y0, h, along, strips = true, caps = true) => {
    const w = b.x1 - b.x0;
    const d = b.z1 - b.z0;
    if (caps) {
      slab(m.shell, (b.x0 + b.x1) / 2, y0 - 0.03, (b.z0 + b.z1) / 2, w, 0.06, d);
      slab(m.graphite, (b.x0 + b.x1) / 2, y0 + 0.005, (b.z0 + b.z1) / 2, along === 'x' ? w : 0.5, 0.012, along === 'x' ? 0.5 : d);
      slab(m.skin, (b.x0 + b.x1) / 2, y0 + h + 0.04, (b.z0 + b.z1) / 2, w, 0.08, d);
    }
    if (!strips) return;
    const len = along === 'x' ? w : d;
    const n = Math.max(1, Math.round(len / 1.6));
    for (let i = 0; i < n; i++) {
      const t = -len / 2 + (i + 0.5) * (len / n);
      const x = along === 'x' ? (b.x0 + b.x1) / 2 + t : (b.x0 + b.x1) / 2;
      const z = along === 'x' ? (b.z0 + b.z1) / 2 : (b.z0 + b.z1) / 2 + t;
      slab(strip, x, y0 + h - 0.01, z, along === 'x' ? 0.5 : 0.16, 0.02, along === 'x' ? 0.16 : 0.5);
      lamp(x, y0 + h - 0.15, z, TUNGSTEN, 2.1, 3.2);
    }
  };
  // every box room's four walls, each cut at its doors, and its floor and ceiling
  const shell = (r, along, caps = true) => {
    const b = box(r);
    wall(b.x0, b.z0, b.x1, b.z0, r.h, gapsOn(r.id, 'x', b.z0).map(([a, c, h]) => [a - b.x0, c - b.x0, h]));
    wall(b.x1, b.z1, b.x0, b.z1, r.h, gapsOn(r.id, 'x', b.z1).map(([a, c, h]) => [b.x1 - c, b.x1 - a, h]));
    wall(b.x0, b.z1, b.x0, b.z0, r.h, gapsOn(r.id, 'z', b.x0).map(([a, c, h]) => [b.z1 - c, b.z1 - a, h]));
    wall(b.x1, b.z0, b.x1, b.z1, r.h, gapsOn(r.id, 'z', b.x1).map(([a, c, h]) => [a - b.z0, c - b.z0, h]));
    floorAndCeiling(b, r.y, r.h, along, true, caps);
  };

  // ── the ring, the spur, the tunnel, the ramp's bay and the bunks: walled boxes; the ring's corners cut round ──
  for (const id of ['ringN', 'ringS']) shell(rooms.get(id), 'x');
  for (const id of ['ringE', 'ringW']) shell(rooms.get(id), 'z');
  for (const id of ['ringNE', 'ringSE', 'ringSW', 'ringNW']) {
    const r = rooms.get(id);
    floorAndCeiling(box(r), 0, r.h, 'x', false);
    // the outer corner, a padded diagonal, and the inner corner's post: the curve the walker's solids keep you to
    const sx = Math.sign(r.x);
    const sz = Math.sign(r.z);
    wall(sx * RING.out, sz * (RING.out - 0.75), sx * (RING.out - 0.75), sz * RING.out, r.h);
    cyl(m.graphite, sx * RING.in, r.h / 2, sz * RING.in, 0.3, r.h);
    slab(strip, r.x, r.h - 0.01, r.z, 0.4, 0.02, 0.4);
    lamp(r.x, r.h - 0.15, r.z, TUNGSTEN, 1.8, 3);
  }
  // (the ring's outer walls are cut by the corners' diagonals: the side rooms' outer walls stop short of them)
  shell(rooms.get('spur'), 'z');
  shell(rooms.get('tunnelA'), 'x');
  shell(rooms.get('tunnelB'), 'z');
  // (the cockpit's tunnel is the films' round tube: arched frames over it every 0.7 m, padding between them)
  for (const [id, along] of [
    ['tunnelA', 'x'],
    ['tunnelB', 'z'],
  ]) {
    const r = rooms.get(id);
    const len = along === 'x' ? r.w : r.d;
    for (let t = 0.35; t < len; t += 0.7) {
      const x = along === 'x' ? r.x - r.w / 2 + t : r.x;
      const z = along === 'x' ? r.z : r.z - r.d / 2 + t;
      at(x, 0, z, along === 'x' ? H : 0, () => {
        ring(m.graphite, 0, 1.45, 0, 0.7, 0.05, 0, Math.PI);
        ring(m.steel, 0, 1.45, 0.06, 0.66, 0.015, 0, Math.PI);
      });
    }
  }
  shell(rooms.get('ramp'), 'x');
  shell(rooms.get('bunks'), 'z');
  shell(rooms.get('hold'), 'x');
  // (the core: open through its deck and its ceiling round the ladder, a hatch's rim each way, the wells over and under)
  shell(rooms.get('core'), 'z', false);
  for (const [x0, x1, z0, z1] of [
    [-1, 1, -1, -0.62],
    [-1, 1, 0.62, 1],
    [-1, -0.62, -0.62, 0.62],
    [0.62, 1, -0.62, 0.62],
  ])
    for (const y of [-0.03, 2.24]) slab(y < 0 ? m.shell : m.skin, (x0 + x1) / 2, y, (z0 + z1) / 2, x1 - x0, 0.06, z1 - z0);
  for (const y of [0, 2.2]) ring(m.steel, 0, y, 0, 0.62, 0.035, H);
  lamp(0.7, 1.95, 0.7, TUNGSTEN, 2.2, 3.4);
  lamp(-0.7, 1.95, -0.7, TUNGSTEN, 2.2, 3.4);
  bounce(0.7, 1.95, 0.7, TUNGSTEN, 2.2, 3.4, 0);

  // ── the ramp: raised and sealed, its hydraulic rams and the warning lamp over it ──
  const rp = rooms.get('ramp');
  at(rp.x + 0.6, 0, rp.z, 0, () => {
    slab(m.steel, 0, 0.55, 0, 2.0, 0.1, 1.5, 0, 0, -0.5);
    for (const s of [-1, 1]) cyl(m.aluminium, -0.5, 0.6, s * 0.6, 0.04, 1.1, 0, 0.9);
    for (let i = 0; i < 6; i++) slab(i % 2 ? m.black : m.orange, -0.85 + i * 0.34, 0.12, 0.8, 0.32, 0.2, 0.04);
    slab(m.cherry, 0.9, 1.9, -0.9, 0.12, 0.08, 0.05);
    halo(m.cherry, 0.9, 1.9, -0.86, 0.3, 0.3, 0.25);
  });
  illuminate(rp.x + 1.5, 1.85, rp.z - 0.8, 0xff3a24, 0.45, 2.2);
  lamp(rp.x - 0.8, 2.0, rp.z, TUNGSTEN, 2.0, 3.4);

  // ── the bunks: two berths along the port wall, a locker between ──
  const bk = rooms.get('bunks');
  for (const [z, y] of [
    [-7.6, 0.45],
    [-7.6, 1.35],
    [-5.4, 0.45],
  ]) {
    slab(m.graphite, bk.x - bk.w / 2 + 0.85, y - 0.1, z, 1.7, 0.08, 1.9);
    soft(m.tan, bk.x - bk.w / 2 + 0.85, y, z, 1.6, 0.16, 1.8, 0.06);
  }
  slab(m.steel, bk.x - bk.w / 2 + 0.85, 1.0, -6.5, 1.7, 2.0, 0.08);
  lamp(bk.x, 2.0, bk.z, 0xffcf9a, 1.6, 3.5);
  bounce(bk.x, 2.0, bk.z, 0xffcf9a, 1.6, 3.5, 0);

  // ── the core: the ladder up into the dorsal well and down into the ventral one, its tube and the wells ──
  for (const s of [-1, 1]) cyl(m.steel, s * 0.25, 0.9, 0.35, 0.025, 6.6);
  for (let y = -2.3; y < 4.1; y += 0.3) cyl(m.aluminium, 0, y, 0.35, 0.018, 0.5, 0, H);
  // (the dorsal well's wall stops at the dome's rim, 1.45 m up, so a gunner's head is in the dome, as on screen)
  for (const [y, h] of [
    [2.3, 1.45],
    [-2.4, 2.2],
  ]) {
    // a well: its round wall, its floor ring, the gunner's seat on its swing arm, the guns' grips, the dome's ribs
    ring(m.graphite, 0, y + 0.02, 0, 1.15, 0.05, H);
    cyl(m.shell, 0, y - 0.03, 0, 1.2, 0.06);
    for (let i = 0; i < 12; i++) at(0, y, 0, (i / 12) * Math.PI * 2, () => slab(m.skin, 0, h / 2, -1.16, 0.62, h, 0.06));
    at(0, y, -0.45, 0, () => {
      soft(m.putty, 0, 0.55, 0, 0.55, 0.12, 0.5, 0.05);
      soft(m.putty, 0, 0.85, 0.24, 0.55, 0.6, 0.1, 0.05);
      for (const s of [-1, 1]) cyl(m.black, s * 0.32, 1.05, -0.35, 0.03, 0.3, H);
      slab(m.graphite, 0, 1.2, -0.55, 0.8, 0.35, 0.2);
      slab(m.ice, 0, 1.26, -0.44, 0.5, 0.14, 0.02);
    });
    lamp(0.8, y + 0.9, 0.5, 0xbfd6ff, 1.0, 2.4);
    bounce(0.8, y + 0.9, 0.5, 0xbfd6ff, 1.0, 2.4, y);
  }
  const glass = [];
  const pane = new THREE.MeshPhysicalMaterial({ color: 0x9fb4c8, metalness: 0, roughness: 0.03, transparent: true, opacity: 0.08, depthWrite: false, envMapIntensity: 0.25 });
  for (const [y, up] of [
    [2.3 + 1.45, 1],
    [-2.4, -1],
  ]) {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1.15, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), pane);
    dome.position.y = y;
    dome.scale.y = 0.55 * up;
    glass.push(dome);
    for (let i = 0; i < 6; i++) at(0, y, 0, (i / 6) * Math.PI, () => ring(m.graphite, 0, 0, 0, 1.15, 0.03, 0, Math.PI));
  }

  // ── the hold's own: the explorer's dejarik table and its couch, the engineering station; a lamp over the table ──
  const before = new Map([...k.batches].map(([mat, list]) => [mat, list.length]));
  const measure = () => {
    const b = new THREE.Box3();
    for (const [mat, list] of k.batches) for (const g of list.slice(before.get(mat) ?? 0)) (g.computeBoundingBox(), b.union(g.boundingBox));
    for (const [mat, list] of k.batches) before.set(mat, list.length);
    return { x0: b.min.x, x1: b.max.x, z0: b.min.z, z1: b.max.z, y0: 0, y1: Math.min(1.1, b.max.y) };
  };
  at(PARTS.table.x, 0, PARTS.table.z, PARTS.table.yaw, () => buildTable(k, m));
  const table = measure();
  at(PARTS.station.x, 0, PARTS.station.z, PARTS.station.yaw, () => buildStation(k, m, fit));
  const station = { ...measure(), y1: 2.0 };
  const hd = rooms.get('hold');
  illuminate(3.0, 2.25, -7.4, 0xf8f5ff, cheap ? 9 : 7, 6);
  lamp(5.6, 2.2, -5.2, 0xffc08c, 2.2, 3.2);
  lamp(1.6, 2.2, -9.2, 0xb3d1ff, 3.0, 4);
  lamp(hd.x, 2.25, hd.z + 2.0, 0xffa047, 1.6, 3);

  // ── the merge: one mesh a finish ──
  const root = new THREE.Scene();
  root.name = 'falcon-inside';
  for (const [mat, list] of k.batches) {
    if (!list.length) continue;
    const mesh = new THREE.Mesh(mergeGeometries(list), mat);
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
  }
  for (const o of [...k.scene.children]) if (!o.isLight || o.isPointLight) root.add(o); // (the halos and the lamps; the kit's hemisphere is not made here)
  for (const g of glass) root.add(g);
  for (const l of bounces) root.add(l);

  // ── the cockpit: the explorer's cabin, its glass the canopy the star comes in through ──
  const cabin = await buildCabin();
  // (its panels at under half the explorer's power: there they light a cabin with no lamp of its own, here the
  // cockpit has its lamps and the star through the glass; their glow cards follow the panels' power)
  for (const e of cabin.emissives) e.emissiveIntensity *= 0.4;
  const cab = new THREE.Group();
  cab.position.set(PARTS.cabin.x, 0, PARTS.cabin.z);
  cab.rotation.y = PARTS.cabin.yaw;
  for (const mesh of cabin.meshes) {
    mesh.castShadow = mesh.receiveShadow = !mesh.material.isShaderMaterial;
    cab.add(mesh);
  }
  root.add(cab);
  for (const [x, y, z, c, p, r] of [
    [-0.6, 1.4, 0.3, 0xcadfff, 1.4, 2.8],
    [0.6, 1.4, 0.3, 0xcadfff, 1.4, 2.8],
    [0, 1.42, 2.2, 0xffbb70, 1.6, 1.9],
  ]) {
    const l = new THREE.PointLight(c, p, r, 1.8);
    l.position.set(PARTS.cabin.x + x, y, PARTS.cabin.z + z);
    root.add(l);
  }

  // ── outside the glass: the stars, and the system's star as a disc where the key comes from (aboard.js turns it) ──
  const sky = starfield(cheap ? 2500 : 6000);
  root.add(sky);
  const star = new THREE.Mesh(new THREE.CircleGeometry(4, 32), new THREE.MeshBasicMaterial({ color: 0xfff3e0, toneMapped: true }));
  star.material.color.multiplyScalar(40);
  root.add(star);

  const sun = new THREE.DirectionalLight(0xfff4e6, 1);
  sun.position.set(PARTS.cabin.x, 30, PARTS.cabin.z - 30);
  sun.target.position.set(PARTS.cabin.x, 0, PARTS.cabin.z);
  root.add(sun, sun.target);

  // (every plain metal, paint and rubber on the Destroyer decks' finish: the scanned plate as relief, a roughness that
  // varies, wear at a boot's and a hand's height; a lower tier reads the smaller scan)
  const scan = await new THREE.TextureLoader()
    .loadAsync(`${import.meta.env.BASE_URL}models/imperial/interior/bridge-metal${cheap ? '-sm' : ''}.webp`)
    .catch(() => null);
  if (scan) {
    scan.wrapS = scan.wrapT = THREE.RepeatWrapping;
    scan.anisotropy = 8;
  }
  // (the hold's plain finishes by name: its glossed floor, the scanned plate and padding, and the cabin's own keep theirs)
  const plain = new Set([m.black, m.rubber, m.steel, m.aluminium, m.graphite, m.bronze, m.slate, m.enamel, m.orange, m.blue, m.brass, m.red]);
  finishRoom(root, { scan, floors: [0], skip: new Set([...k.emissives, ...cabin.emissives]), only: plain });

  // (what each corner keeps from the light, baked once off the page's thread into the built rooms' meshes, as the
  // Destroyer's decks are: stationFinish.js's bake, read by the finish the house look teaches; the glass, the glows,
  // the sky and the cockpit's modelled cabin, which has its own, left out)
  const unlit = new Set([...k.emissives, ...cabin.emissives]);
  const shaded = [];
  root.traverse((o) => {
    if (!o.isMesh || o.parent !== root || glass.includes(o) || !o.geometry?.attributes?.normal) return;
    if ([].concat(o.material).some((m) => unlit.has(m) || !m?.isMeshStandardMaterial)) return;
    withAO(o.geometry);
    shaded.push(o);
  });
  // (taught before the bake, so the room's programs are made once, the bake's arrival not among their keys: its
  // corners read open, `_ao` 0, until it lands, and the bake sets each finish's lift as it does)
  for (const o of shaded) teachFinish(o.material, { ao: true, lift: liftFor(o.geometry.userData.aoMean ?? 1) });
  const ao = bakeStationAO(root, { reach: 0.9 });
  // (the room as its own reflection: the cockpit's from between the seats; the decks' from the hold's starboard aft
  // corner at eye height, over plain deck plate, clear of the table's couch, the station and the coloured lamps, so
  // every ceiling and wall in the decks wears a neutral room and not the board's)
  const unlitAll = new Set([...unlit, star.material]);
  const probes = [];
  // (worn black before the room is first drawn; taken as it is first drawn: rooms/reflect.js's two steps)
  const reflect = (renderer) => {
    if (probes.length) return true;
    const c = roomProbe(renderer, { tier, skip: unlitAll, under: cab });
    if (!c) return false;
    probes.push({ probe: c, at: [PARTS.cabin.x, 1.3, PARTS.cabin.z + 0.8] });
    const h = roomProbe(renderer, { tier, skip: unlitAll, under: root });
    if (h) probes.push({ probe: h, at: HOLD_PROBE });
    return true;
  };
  // (the star's disc out of the cube: it is where this visit's star is, and the cube is kept for every visit)
  const mirror = () => probes.every(({ probe, at }) => probe.take(root, at, { hide: [star] }));

  const lamps = [];
  root.traverse((o) => o.isPointLight && lamps.push(o));
  return {
    root,
    lamps,
    sun,
    // (the star's disc out along `dir`, the ship's frame, facing back in)
    aim(dir) {
      star.position.set(PARTS.cabin.x + dir.x * 380, dir.y * 380, PARTS.cabin.z + dir.z * 380);
      star.lookAt(PARTS.cabin.x, 0, PARTS.cabin.z);
    },
    glass,
    ao,
    air: airOf({ lamps }), // (the shafts and haze under its ceiling lamps, for the walk's picture)
    reflect,
    mirror,
    emissives: [...k.emissives, ...cabin.emissives],
    solids: [{ box: table }, { box: station }],
    dispose() {
      for (const { probe } of probes) probe.dispose();
      root.traverse((o) => {
        o.geometry?.dispose?.();
        for (const mat of [].concat(o.material ?? [])) {
          for (const v of Object.values(mat)) if (v?.isTexture) v.dispose();
          mat.dispose?.();
        }
      });
    },
  };
}

// Stars on a sphere 420 m out, round the ship: points of a pixel or two, their brightness spread as a sky's is (many
// faint, a few bright) and their colours from red to blue-white. Seeded, so it is the same sky each time.
function starfield(n) {
  let seed = 7;
  const rnd = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296);
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const tint = [
    [1, 0.72, 0.52],
    [1, 0.88, 0.74],
    [1, 0.97, 0.92],
    [0.86, 0.9, 1],
    [0.7, 0.8, 1],
  ];
  for (let i = 0; i < n; i++) {
    const u = rnd() * 2 - 1;
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(1 - u * u);
    pos.set([Math.cos(a) * r * 420, u * 420, Math.sin(a) * r * 420], i * 3);
    const b = 0.5 + Math.pow(rnd(), 9) * 9;
    const t = tint[Math.floor(rnd() * tint.length)];
    col.set([t[0] * b, t[1] * b, t[2] * b], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const points = new THREE.Points(g, new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, vertexColors: true, depthWrite: false }));
  points.position.set(PARTS.cabin.x, 0, PARTS.cabin.z);
  points.frustumCulled = false;
  return points;
}
