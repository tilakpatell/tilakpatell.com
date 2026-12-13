// Contact’s own scene: what moves in the comms array, and what is built in
// code there beyond the models and panels its plan places (contact.js).
//
//   the great dish, out of the control room’s east glass on its arm: it slews and nods as it tracks,
//     lamps round its rim, a beacon going round on its yoke (seen from the hall, the deck and the post room)
//   the array’s model on its dais in the hall: a ring in the floor, a mote a world going round over it
//   embassy row: a counter a world (the stations’ own stall), tinted its world’s way; something of that
//     world’s turning over it inside a ring of its colour (a model from the repository, by its URL: a
//     world’s code is never imported), banners either side of its sign, and the mail tube under the
//     ceiling with a drop to every booth, capsules going down it
//   the post room: a tube a channel up its north wall and out through the east, capsules rising in each;
//     mail drones on their rounds under the ceiling with a parcel each, an owl on the pigeonholes
//   the listening post: a wall of scopes, a trace a world, drawn a few times a second on one canvas
//   the observation deck: the telescope, tracking
//   its things to do (contact.js’s `todo`): E at a tube head picks its channel for the sheet the word is
//     sent from (contactSheets.jsx’s Send); each word sent leaves as a probe, a bright capsule shot up that
//     tube and out through the hull, its hatch flashing (contactPost.js’s outbox, taken as the room comes
//     back); a world tuned at the dial is locked on its scope
//
// Everything is stepped only while its room is drawn. createScene’s shape is homeDress.js’s.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { creased, grain } from '../../../../lib/three/grain';
import { partsOf } from '../insideDress';
import { BOOTH, boothsOf, listenDesk, tubesOf } from './contact';
import { outbox } from './contactPost';

// something of each world’s for its booth: [the model, metres along its longest side]
const EMBLEMS = Object.freeze({
  starwars: ['/models/galaxy/surface/mousedroid.glb', 0.75],
  music: ['/models/music/sm/sitar.glb', 1.15],
  transformers: ['/models/cybertron/matrix.lo.glb', 0.6],
  breakingbad: ['/models/albuquerque/world/rv.glb', 1.05],
  office: ['/models/office/clock.glb', 0.6],
  rickmorty: ['/models/wardrobe/portalgun.glb', 0.62],
  gaming: ['/models/mario64/star.glb', 0.6],
  travel: ['/models/c137/rm/curioglobe.glb', 0.7],
  caribbean: ['/models/universe/props/doubloon.glb', 0.55],
  potter: ['/models/hogwarts/hall/sorting-hat.lo.glb', 0.7],
});
const STALL = (tier) => `/models/universe/inside/own-stall${tier === 'low' ? 'lo' : ''}.glb`;
const DRONE = '/models/galaxy/surface/probe.glb';
const OWL = '/models/hogwarts/props/owl.lo.glb';
// the station’s own CC0 pieces (scripts/home-contact-models.mjs), a cut a quality level as homeDress.js’s homeUrl
const OWN_CUT = Object.freeze({ ultra: 'hq', high: 'hq', mid: '', low: 'lo' });
const own = (name, tier) => `/models/universe/home/contact/${name}${OWN_CUT[tier] ?? ''}.glb`;
const CHANNELS = Object.freeze({ email: '#ff8fb8', github: '#e9eef5', linkedin: '#5cb8ff' });
const TAU = Math.PI * 2;
const UP = new THREE.Vector3(0, 1, 0);

const boxOf = (plan, id) => {
  const r = plan.rooms.find((x) => x.id === id);
  return { x0: r.x - r.w / 2, x1: r.x + r.w / 2, z0: r.z - r.d / 2, z1: r.z + r.d / 2, h: r.h };
};

export function createScene({ tier = 'high', accent = '#ff8fb8', plan, words, inRoom, keep, load, shows, doing = null }) {
  const low = tier === 'low';
  const B = Object.fromEntries(plan.rooms.map((r) => [r.id, boxOf(plan, r.id)]));
  const H = B.hall;
  const mid = (H.z0 + H.z1) / 2;
  const round = low ? 12 : 20;
  const metal = (colour, extra = {}) => keep(grain(new THREE.MeshStandardMaterial({ color: colour, roughness: 0.5, metalness: 0.65, ...extra }), 'metal', { repeat: 2, strength: 0.7, tier }));
  const glow = (colour, k = 1.6, extra = {}) => keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(k), toneMapped: false, ...extra }));
  const beam = (colour, opacity = 0.22) => keep(new THREE.MeshBasicMaterial({ color: colour, toneMapped: false, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  const hull = metal('#d5dae2');
  const dark = metal('#2a2e37', { roughness: 0.6 });
  const brass = metal('#b98a3c', { roughness: 0.35, metalness: 0.9 });
  const pink = glow(accent);
  const glass = keep(new THREE.MeshStandardMaterial({ color: '#cfeaff', roughness: 0.08, metalness: 0, transparent: true, opacity: 0.2, depthWrite: false }));
  // (several shapes as one mesh of one material)
  const one = (list, material, name) => {
    const flat = list.map((x) => (x.index ? x.toNonIndexed() : x));
    const g = keep(mergeGeometries(flat, false));
    for (const x of [...list, ...flat]) x.dispose();
    const m = new THREE.Mesh(g, material);
    m.name = name;
    return m;
  };
  // one of the station’s own models, stood in a room as many times as `at` says: [{ x, y, z, yaw, tilt?, s? }]
  // (tilt: about its own x, a postcard laid flat); one instanced mesh a part. Returns its promise.
  const placed = (name, room, at) =>
    load(own(name, tier))
      .then((gltf) => {
        const got = gltf && partsOf(gltf.scene);
        if (!got) return;
        const e = new THREE.Euler();
        for (const part of got.parts) {
          const mesh = new THREE.InstancedMesh(keep(part.geometry), keep(part.material), at.length);
          at.forEach((a, i) => mesh.setMatrixAt(i, m4.compose(p.set(a.x, a.y, a.z), q.setFromEuler(e.set(a.tilt ?? 0, a.yaw ?? 0, 0, 'YXZ')), s.setScalar(a.s ?? 1))));
          mesh.name = `contact-${name}`;
          mesh.computeBoundingSphere();
          inRoom(room, mesh);
        }
      })
      .catch(() => null);
  const cyl = (r0, r1, h, x = 0, y = 0, z = 0, seg = round) => new THREE.CylinderGeometry(r0, r1, h, seg).translate(x, y + h / 2, z);
  const block = (w, h, d, x = 0, y = 0, z = 0) => creased(new THREE.BoxGeometry(w, h, d).toNonIndexed()).translate(x, y + h / 2, z);
  // a rod from a to b
  const rod = (a, b, r, seg = 12) => {
    const d = new THREE.Vector3().subVectors(b, a);
    const g = new THREE.CylinderGeometry(r, r, d.length(), seg);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize()));
    return g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  };
  const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const steps = []; // [(dt, t, me) => void], each asking shows() for its own room
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3(1, 1, 1);
  const tan = new THREE.Vector3();
  const colour = new THREE.Color();

  // capsules along paths: [{ curve, colour, phase, speed }] as one instanced mesh, each turned along its way
  const capsules = (room, runs, r = 0.1) => {
    const mesh = new THREE.InstancedMesh(keep(new THREE.CapsuleGeometry(r, r * 2.6, 4, 12)), keep(new THREE.MeshBasicMaterial({ toneMapped: false })), runs.length);
    runs.forEach((run, i) => mesh.setColorAt(i, colour.set(run.colour).multiplyScalar(1.5)));
    mesh.name = `contact-capsules-${room}`;
    mesh.frustumCulled = false;
    inRoom(room, mesh);
    steps.push((dt, t) => {
      if (!shows(room)) return;
      runs.forEach((run, i) => {
        const u = (t * run.speed + run.phase) % 1;
        run.curve.getPointAt(u, p);
        run.curve.getTangentAt(u, tan);
        mesh.setMatrixAt(i, m4.compose(p, q.setFromUnitVectors(UP, tan), s.set(1, 1, 1)));
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
  };
  const tubeOf = (curve, r, n) => new THREE.TubeGeometry(curve, n, r, 12, false);
  // a path with its corners rounded (each corner a quarter bend `bend` metres from it)
  const bent = (points, bend = 0.5) => {
    const path = new THREE.CurvePath();
    let from = points[0];
    for (let i = 1; i < points.length; i++) {
      const at = points[i];
      const next = points[i + 1];
      if (!next) {
        path.add(new THREE.LineCurve3(from, at));
        break;
      }
      const a = at.clone().add(from.clone().sub(at).setLength(bend));
      const b = at.clone().add(next.clone().sub(at).setLength(bend));
      path.add(new THREE.LineCurve3(from, a));
      path.add(new THREE.QuadraticBezierCurve3(a, at, b));
      from = b;
    }
    return path;
  };

  // ── the great dish, out of the east glass ──
  {
    const R = 6.4;
    const F = 4.4;
    const at = v3(H.x1 + 20, 1.2, mid);
    const dish = new THREE.Group();
    dish.name = 'contact-great-dish';
    dish.position.copy(at);
    // (the arm from the hull, the pedestal on it)
    const arm = [rod(v3(-19.6, -5.2, -0.9), v3(0, -5.2, -0.9), 0.28), rod(v3(-19.6, -5.2, 0.9), v3(0, -5.2, 0.9), 0.28), rod(v3(-19.6, -3.9, 0), v3(0, -3.9, 0), 0.22)];
    for (let i = 0; i <= 8; i++) {
      const x = -19.4 + i * 2.42;
      arm.push(rod(v3(x, -5.2, -0.9), v3(x, -5.2, 0.9), 0.1), rod(v3(x, -5.2, i % 2 ? -0.9 : 0.9), v3(x, -3.9, 0), 0.1));
      if (i < 8) arm.push(rod(v3(x, -3.9, 0), v3(x + 2.42, -5.2, i % 2 ? 0.9 : -0.9), 0.08));
    }
    dish.add(one(arm, dark, 'arm'));
    dish.add(one([cyl(2.3, 2.6, 0.7, 0, -5.6), cyl(1.5, 2.1, 3.3, 0, -4.9), cyl(1.9, 1.9, 0.35, 0, -1.6)], hull, 'pedestal'));
    const az = new THREE.Group();
    dish.add(az);
    az.add(one([cyl(1.7, 1.8, 0.5, 0, -1.25), block(0.7, 3.4, 1.3, -2.3, -0.9), block(0.7, 3.4, 1.3, 2.3, -0.9), block(5.3, 0.5, 1.5, 0, -0.9)], dark, 'yoke'));
    const el = new THREE.Group();
    el.position.y = 2;
    az.add(el);
    // (the bowl: a paraboloid, turned; its ribs and its ring behind; the feed on four struts)
    const profile = Array.from({ length: 15 }, (_, i) => new THREE.Vector2((R * i) / 14 || 0.001, (((R * i) / 14) ** 2) / (4 * F)));
    const bowl = new THREE.Mesh(keep(new THREE.LatheGeometry(profile, low ? 28 : 48)), keep(grain(new THREE.MeshStandardMaterial({ color: '#9aa0ab', roughness: 0.55, metalness: 0.3, side: THREE.DoubleSide }), 'metal', { repeat: 6, strength: 0.5, tier })));
    bowl.position.y = -0.4;
    el.add(bowl);
    const depth = R ** 2 / (4 * F);
    const back = [new THREE.TorusGeometry(R, 0.13, 10, low ? 28 : 48).rotateX(Math.PI / 2).translate(0, depth - 0.4, 0), new THREE.TorusGeometry(R * 0.55, 0.1, 10, low ? 24 : 40).rotateX(Math.PI / 2).translate(0, (R * 0.55) ** 2 / (4 * F) - 0.62, 0), cyl(1.1, 0.7, 1.1, 0, -1.5), rod(v3(-2.3, -0.9, 0), v3(2.3, -0.9, 0), 0.3)];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      const [cx, cz] = [Math.cos(a), Math.sin(a)];
      back.push(rod(v3(cx * 0.8, -1.2, cz * 0.8), v3(cx * R * 0.98, depth - 0.52, cz * R * 0.98), 0.07));
    }
    el.add(one(back, dark, 'ribs'));
    const feed = [cyl(0.34, 0.5, 0.9, 0, F - 0.9), cyl(0.7, 0.7, 0.12, 0, F - 1.05)];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + 0.6;
      feed.push(rod(v3(Math.cos(a) * R * 0.8, (R * 0.8) ** 2 / (4 * F) - 0.4, Math.sin(a) * R * 0.8), v3(Math.cos(a) * 0.4, F - 0.7, Math.sin(a) * 0.4), 0.06));
    }
    el.add(one(feed, hull, 'feed'));
    // (lamps round the rim, and the lamp at the feed that beats)
    const lamps = [];
    for (let i = 0; i < 24; i++) lamps.push(new THREE.SphereGeometry(0.09, 12, 8).translate(Math.cos((i / 24) * TAU) * R, depth - 0.3, Math.sin((i / 24) * TAU) * R));
    el.add(one(lamps, pink, 'rim-lamps'));
    const beat = keep(new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }));
    el.add(new THREE.Mesh(keep(new THREE.SphereGeometry(0.2, 16, 12).translate(0, F + 0.1, 0)), beat));
    // (the beacon on the yoke: a lamp and its two beams going round)
    const beacon = new THREE.Group();
    beacon.position.set(2.3, 2.6, 0);
    beacon.add(new THREE.Mesh(keep(new THREE.SphereGeometry(0.22, 16, 12)), pink));
    if (!low) beacon.add(one([new THREE.ConeGeometry(0.9, 9, 20, 1, true).rotateZ(Math.PI / 2).translate(4.5, 0, 0), new THREE.ConeGeometry(0.9, 9, 20, 1, true).rotateZ(-Math.PI / 2).translate(-4.5, 0, 0)], beam(accent, 0.05), 'beams'));
    az.add(beacon);
    inRoom('hall', dish);
    // (the beacon’s beam coming in through the glass: a band of its light across the hall’s floor, from
    // the window to the far wall, where the beam points as it goes round)
    const washGeo = keep(new THREE.BufferGeometry());
    const washAt = new THREE.BufferAttribute(new Float32Array(12), 3);
    washGeo.setAttribute('position', washAt);
    washGeo.setIndex([0, 1, 2, 2, 1, 3]);
    const wash = new THREE.Mesh(washGeo, beam(accent, 0.16));
    wash.name = 'contact-beacon-wash';
    wash.frustumCulled = false;
    wash.renderOrder = 1;
    inRoom('hall', wash);
    const [wx0, wx1, wz0, wz1] = [H.x0 + 0.9, H.x1 - 1.3, H.z0 + 0.9, H.z1 - 0.9];
    const sweep = (angle) => {
      // (the beam’s two arms are a half turn apart: the one pointing at the hull)
      let a = angle % Math.PI;
      if (a < 0) a += Math.PI;
      a -= Math.PI / 2; // (0: straight at the glass)
      const zAt = (x, da) => at.z + (at.x - x) * Math.tan(a + da);
      const mid0 = zAt(wx1, 0);
      wash.visible = Math.abs(a) < 0.6 && mid0 > wz0 && mid0 < wz1;
      if (!wash.visible) return;
      const clamp = (z) => Math.min(wz1, Math.max(wz0, z));
      washAt.setXYZ(0, wx1, 0.045, clamp(zAt(wx1, -0.035)));
      washAt.setXYZ(1, wx1, 0.045, clamp(zAt(wx1, 0.035)));
      washAt.setXYZ(2, wx0, 0.045, clamp(zAt(wx0, -0.035)));
      washAt.setXYZ(3, wx0, 0.045, clamp(zAt(wx0, 0.035)));
      washAt.needsUpdate = true;
    };
    const white = new THREE.Color('#ffffff');
    steps.push((dt, t) => {
      dish.visible = shows('hall') || shows('deck') || shows('post');
      if (!shows('hall')) wash.visible = false;
      else sweep(t * 1.1 + az.rotation.y);
      if (!dish.visible) return;
      // (its bowl turned toward the hull and up, so the control room looks into it as it tracks)
      az.rotation.y = 1.15 + Math.sin(t * 0.11) * 0.6;
      el.rotation.x = -0.95 + Math.sin(t * 0.17 + 1) * 0.14;
      beacon.rotation.y = t * 1.1;
      beat.color.copy(white).multiplyScalar(0.5 + 2 * Math.max(0, Math.sin(t * 2.4)) ** 6);
    });
  }

  const worlds = boothsOf(B.row);
  // rings and a mote a world going round: the signals the array hears, over a table or a dais
  const holo = (room, x, y, z, k) => {
    if (low) return;
    const rings = new THREE.Group();
    rings.position.set(x, y, z);
    rings.scale.setScalar(k);
    const hoops = one([new THREE.TorusGeometry(2.4, 0.012 / k, 8, 64).rotateX(Math.PI / 2), new THREE.TorusGeometry(1.7, 0.012 / k, 8, 64).rotateX(Math.PI / 2 + 0.35), new THREE.TorusGeometry(1.1, 0.012 / k, 8, 48).rotateX(Math.PI / 2 - 0.5)], beam(accent, 0.7), 'rings');
    rings.add(hoops);
    const motes = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(0.07 / Math.sqrt(k), 12, 8)), keep(new THREE.MeshBasicMaterial({ toneMapped: false })), worlds.length);
    worlds.forEach((w, i) => motes.setColorAt(i, colour.set(w.accent).multiplyScalar(1.6)));
    motes.frustumCulled = false;
    rings.add(motes);
    inRoom(room, rings);
    steps.push((dt, t) => {
      if (!shows(room)) return;
      hoops.rotation.y = t * 0.2;
      worlds.forEach((w, i) => {
        const r = 1.1 + (i % 3) * 0.65;
        const a = t * (0.5 - (i % 3) * 0.13) + i * 2.4;
        motes.setMatrixAt(i, m4.makeTranslation(Math.cos(a) * r, Math.sin(a * 0.7 + i) * 0.25, Math.sin(a) * r));
      });
      motes.instanceMatrix.needsUpdate = true;
    });
  };

  // ── the hall: the lines in its floor (the aisle’s edges, a way to each wing’s door), the dais under
  // the array’s model, a mote a world going round over it ──
  {
    const line = (x0, z0, x1, z1) => new THREE.BoxGeometry(Math.abs(x1 - x0) + 0.08, 0.02, Math.abs(z1 - z0) + 0.08).translate((x0 + x1) / 2, 0.03, (z0 + z1) / 2);
    const lines = [];
    for (const k of [-1, 1]) {
      lines.push(line(k * 2.6, H.z0 + 0.7, k * 2.6, H.z1 - 0.7));
      lines.push(line(k * 2.6, H.z1 - 2.4, k * 13, H.z1 - 2.4), line(k * 13, H.z1 - 2.4, k * 13, H.z1 - 0.7));
      lines.push(line(k * 2.6, H.z0 + 2.4, k * 14, H.z0 + 2.4), line(k * 14, H.z0 + 2.4, k * 14, H.z0 + 0.7));
    }
    lines.push(line(-2.6, mid, -6.9, mid), line(-13.1, mid, H.x0 + 0.7, mid), line(2.6, mid, 5.2, mid));
    inRoom('hall', one(lines, glow(accent, 0.75), 'contact-floor-lines'));
    const [x, z] = [-10, mid];
    inRoom('hall', one([new THREE.RingGeometry(2.05, 2.2, 48).rotateX(-Math.PI / 2).translate(x, 0.03, z), new THREE.RingGeometry(2.75, 2.8, 48).rotateX(-Math.PI / 2).translate(x, 0.03, z)], pink, 'contact-dais'));
    holo('hall', x, 4.3, z, 1);
  }
  // (and a small one over the lounge’s table)
  {
    const G = B.lounge;
    holo('lounge', G.x0 + 4.4, 2.1, (G.z0 + G.z1) / 2 - 0.2, 0.42);
  }

  // ── embassy row ──
  const R = B.row;
  const rowReady = [];
  {
    const cx = (R.x0 + R.x1) / 2;
    const ty = R.h - 0.75;
    // (a strip of its colour under each sign; a banner either side of it, swaying)
    const strips = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(0.06, 0.06, 3)), keep(new THREE.MeshBasicMaterial({ toneMapped: false })), worlds.length);
    const banners = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(0.75, 2.6, 1, 6).translate(0, -1.3, 0)), keep(grain(new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, side: THREE.DoubleSide }), 'cloth', { repeat: 2, tier })), worlds.length * 2);
    const rods = [];
    const rings = new THREE.InstancedMesh(keep(new THREE.TorusGeometry(0.62, 0.018, 8, 40)), keep(new THREE.MeshBasicMaterial({ toneMapped: false })), worlds.length);
    const pads = new THREE.InstancedMesh(keep(new THREE.CylinderGeometry(0.34, 0.4, 0.07, round)), dark, worlds.length);
    const hang = [];
    worlds.forEach((b, i) => {
      const fx = Math.sin(b.yaw);
      const wall = b.side === 'w' ? R.x0 : R.x1;
      strips.setMatrixAt(i, m4.makeTranslation(wall + fx * 0.9, 3.1, b.z));
      strips.setColorAt(i, colour.set(b.accent).multiplyScalar(1.5));
      for (const k of [-1, 1]) {
        const j = hang.length;
        hang.push({ x: wall + fx * 1.02, y: 5.6, z: b.z + k * 2.05, yaw: b.yaw, phase: i * 1.7 + k });
        banners.setColorAt(j, colour.set(b.accent).lerp(new THREE.Color('#1c1f27'), 0.25));
        rods.push(rod(v3(wall + fx * 0.82, 5.62, b.z + k * 2.05 - 0.45), v3(wall + fx * 0.82, 5.62, b.z + k * 2.05 + 0.45), 0.025).translate(fx * 0.2, 0, 0));
      }
      rings.setColorAt(i, colour.set(b.accent).multiplyScalar(1.4));
    });
    for (const m of [strips, banners, rings, pads]) m.frustumCulled = false;
    inRoom('row', strips);
    inRoom('row', banners);
    inRoom('row', rings);
    inRoom('row', one(rods, brass, 'contact-banner-rods'));
    const sway = (t) => {
      hang.forEach((h, j) => {
        q.setFromAxisAngle(UP, h.yaw);
        const tilt = new THREE.Quaternion().setFromAxisAngle(v3(1, 0, 0), Math.sin(t * 0.9 + h.phase) * 0.05);
        banners.setMatrixAt(j, m4.compose(p.set(h.x, h.y, h.z), q.multiply(tilt), s.set(1, 1, 1)));
      });
      banners.instanceMatrix.needsUpdate = true;
    };
    sway(0);

    // (what stands on a booth’s roof, set there once the stall’s height is known)
    const turning = [];
    const roofAt = (top) => {
      worlds.forEach((b, i) => pads.setMatrixAt(i, m4.makeTranslation(b.x + Math.sin(b.yaw) * 0.25, top + 0.035, b.z)));
      pads.instanceMatrix.needsUpdate = true;
      for (const t of turning) t.y = top + 0.85;
    };
    // (the counters: the stations’ own stall, one a booth, tinted a little its world’s way)
    rowReady.push(
      load(STALL(tier))
        .then((gltf) => {
          const got = gltf && partsOf(gltf.scene);
          if (!got) return;
          const k = Math.min(BOOTH.w / got.size[0], BOOTH.d / got.size[2], BOOTH.h / got.size[1]);
          roofAt(got.size[1] * k);
          for (const part of got.parts) {
            const mesh = new THREE.InstancedMesh(keep(part.geometry), keep(part.material), worlds.length);
            worlds.forEach((b, i) => {
              mesh.setMatrixAt(i, m4.compose(p.set(b.x, 0, b.z), q.setFromAxisAngle(UP, b.yaw), s.set(k, k, k)));
              mesh.setColorAt(i, colour.set('#ffffff').lerp(new THREE.Color(b.accent), 0.28));
            });
            mesh.name = 'contact-booth';
            mesh.computeBoundingSphere();
            inRoom('row', mesh);
          }
        })
        .catch(() => null),
    );
    // (something of each world’s over its counter, turning inside its ring; a cut crystal where the
    // repository has nothing small of that world’s)
    const crystal = keep(new THREE.OctahedronGeometry(0.3, 0)); // faceted: a cut crystal
    worlds.forEach((b, i) => {
      const fx = Math.sin(b.yaw);
      const holder = new THREE.Group();
      holder.position.set(b.x + fx * 0.25, BOOTH.h + 0.6, b.z);
      holder.name = `contact-emblem-${b.id}`;
      inRoom('row', holder);
      turning.push({ holder, i, y: holder.position.y });
      const em = EMBLEMS[b.id];
      if (!em) {
        // faceted: a cut crystal
        const gem = new THREE.Mesh(crystal, keep(new THREE.MeshStandardMaterial({ color: b.accent, roughness: 0.15, metalness: 0.2, emissive: b.accent, emissiveIntensity: 0.5, flatShading: true })));
        gem.scale.set(1, 1.5, 1);
        holder.add(gem);
        return;
      }
      rowReady.push(
        load(em[0])
          .then((gltf) => {
            const got = gltf && partsOf(gltf.scene);
            if (!got) return;
            const k = em[1] / Math.max(...got.size);
            for (const part of got.parts) {
              const mesh = new THREE.Mesh(keep(part.geometry), keep(part.material));
              mesh.scale.setScalar(k);
              mesh.position.y = (-got.size[1] * k) / 2;
              holder.add(mesh);
            }
          })
          .catch(() => null),
      );
    });
    inRoom('row', pads);
    roofAt(BOOTH.h - 0.25);

    // (the mail tube under the ceiling, a drop to every booth; a capsule a booth going down it)
    const runs = worlds.map((b, i) => {
      const fx = Math.sin(b.yaw);
      const wx = (b.side === 'w' ? R.x0 : R.x1) + fx * 1.05;
      const curve = bent([v3(cx, ty, R.z1 - 0.9), v3(cx, ty, b.z), v3(wx, ty, b.z), v3(wx, 4.95, b.z)], 0.6);
      return { curve, colour: b.accent, phase: (i * 0.37) % 1, speed: 0.05 + (i % 4) * 0.008 };
    });
    const pipes = [tubeOf(new THREE.LineCurve3(v3(cx, ty, R.z1 - 0.3), v3(cx, ty, R.z0 + 0.3)), 0.16, 1)];
    for (const run of runs) {
      const drop = new THREE.CurvePath();
      run.curve.curves.slice(1).forEach((c) => drop.add(c));
      pipes.push(tubeOf(drop, 0.16, low ? 14 : 28));
    }
    const pipe = one(pipes, glass, 'contact-row-tubes');
    pipe.renderOrder = 2;
    inRoom('row', pipe);
    const collars = [];
    for (let z = R.z1 - 2; z > R.z0 + 1; z -= 4) collars.push(new THREE.TorusGeometry(0.19, 0.035, 8, 20).translate(cx, ty, z), rod(v3(cx, ty + 0.2, z), v3(cx, R.h - 0.05, z), 0.03));
    for (const b of worlds) collars.push(cyl(0.26, 0.3, 0.32, (b.side === 'w' ? R.x0 : R.x1) + Math.sin(b.yaw) * 1.05, 4.66, b.z, 16));
    inRoom('row', one(collars, brass, 'contact-row-collars'));
    capsules('row', runs, 0.1);
    steps.push((dt, t) => {
      if (!shows('row')) return;
      if (!low) sway(t);
      for (const { holder, i, y } of turning) {
        holder.rotation.y = t * 0.5 + i;
        holder.position.y = y + Math.sin(t * 1.1 + i * 1.3) * 0.05;
        const b = worlds[i];
        q.setFromEuler(new THREE.Euler(Math.PI / 2 + Math.sin(t * 0.6 + i) * 0.5, t * 0.8 + i, 0));
        rings.setMatrixAt(i, m4.compose(p.set(holder.position.x, y, b.z), q, s.set(1, 1, 1)));
      }
      rings.instanceMatrix.needsUpdate = true;
    });
  }

  // ── the post room ──
  const P = B.post;
  const postReady = [];
  const probe = { send: () => {} }; // (set below: a word sent goes up its tube)
  {
    const heads = tubesOf(P);
    const cabinets = [];
    const bases = [];
    const pipes = [];
    const trims = [];
    const runs = [];
    const ways = {}; // a channel → its tube’s path and its hatch
    heads.forEach((h, i) => {
      const hue = CHANNELS[h.slot] ?? accent;
      // (its cabinet, the hatch you post at, the lamp over it)
      const hz = h.z - 0.35;
      bases.push(cyl(0.56, 0.62, 0.16, h.x, 0, hz), cyl(0.48, 0.52, 0.9, h.x, 0.16, hz), block(0.8, 0.07, 0.42, h.x, 1.0, hz + 0.5));
      cabinets.push(cyl(0.42, 0.46, 1.1, h.x, 1.1, hz), new THREE.SphereGeometry(0.42, round, 10, 0, TAU, 0, Math.PI / 2).scale(1, 0.55, 1).translate(h.x, 2.2, hz));
      trims.push(new THREE.TorusGeometry(0.49, 0.035, 8, round).rotateX(Math.PI / 2).translate(h.x, 1.08, hz), new THREE.TorusGeometry(0.45, 0.03, 8, round).rotateX(Math.PI / 2).translate(h.x, 2.2, hz), new THREE.TorusGeometry(0.25, 0.04, 8, 24).translate(h.x, 1.62, hz + 0.44), cyl(0.24, 0.24, 0.12, h.x, 2.4, hz, 16));
      const lane = P.h - 0.5 - i * 0.42;
      const curve = bent([v3(h.x, 2.5, hz), v3(h.x, lane, hz), v3(h.x, lane, P.z0 + 2.2 + i * 0.5), v3(P.x1 - 0.25, lane, P.z0 + 2.2 + i * 0.5)], 0.5);
      pipes.push(tubeOf(curve, 0.18, low ? 24 : 48));
      for (let k = 0; k < 3; k++) runs.push({ curve, colour: hue, phase: k / 3 + i * 0.11, speed: 0.09 });
      const lamp = new THREE.Mesh(keep(new THREE.BoxGeometry(0.6, 0.04, 0.04).translate(h.x, 1.09, h.z + 0.36)), glow(hue));
      inRoom('post', lamp);
      const hatch = new THREE.Mesh(keep(new THREE.CircleGeometry(0.22, 24).translate(h.x, 1.62, hz + 0.445)), glow(hue, 0.9));
      inRoom('post', hatch);
      ways[h.slot] = { curve, hatch, hue, flash: 0 };
    });
    // (a word sent: a probe shot up its tube, faster than the post, and out through the hull; its hatch flashing)
    const flying = [];
    const bright = keep(new THREE.CapsuleGeometry(0.13, 0.4, 4, 12));
    probe.send = (slot) => {
      const way = ways[slot];
      if (!way) return;
      const mesh = new THREE.Mesh(bright, glow(way.hue, 3));
      mesh.name = 'contact-probe';
      mesh.frustumCulled = false;
      inRoom('post', mesh);
      flying.push({ mesh, way, u: 0 });
      way.flash = 1;
    };
    const base = new THREE.Color();
    steps.push((dt) => {
      for (const way of Object.values(ways)) {
        if (way.flash <= 0) continue;
        way.flash = Math.max(0, way.flash - dt * 0.8);
        way.hatch.material.color.copy(base.set(way.hue)).multiplyScalar(0.9 + way.flash * 3);
      }
      for (let i = flying.length - 1; i >= 0; i--) {
        const f = flying[i];
        // (eased off the hatch, then fast)
        f.u += dt * (0.15 + f.u * 0.9);
        if (f.u >= 1) {
          f.mesh.removeFromParent();
          f.mesh.material.dispose();
          flying.splice(i, 1);
          continue;
        }
        f.way.curve.getPointAt(f.u, p);
        f.way.curve.getTangentAt(f.u, tan);
        f.mesh.position.copy(p);
        f.mesh.quaternion.setFromUnitVectors(UP, tan);
      }
    });
    inRoom('post', one(cabinets, hull, 'contact-tube-heads'));
    inRoom('post', one(bases, dark, 'contact-tube-bases'));
    inRoom('post', one(trims, brass, 'contact-tube-trims'));
    const pipe = one(pipes, glass, 'contact-post-tubes');
    pipe.renderOrder = 2;
    inRoom('post', pipe);
    capsules('post', runs, 0.11);

    // (the drones on their rounds: each an oval under the ceiling, its parcel slung under it)
    const rounds = [
      { x: (P.x0 + P.x1) / 2 + 3, z: (P.z0 + P.z1) / 2 + 0.6, rx: 8, rz: 1.9, y: 3.7, speed: 0.22, phase: 0 },
      { x: (P.x0 + P.x1) / 2 - 3, z: (P.z0 + P.z1) / 2 + 0.3, rx: 6.5, rz: 1.5, y: 4.3, speed: -0.17, phase: 2.1 },
      ...(low ? [] : [{ x: P.x1 - 7, z: (P.z0 + P.z1) / 2 + 0.8, rx: 4, rz: 1.6, y: 3.2, speed: 0.3, phase: 4 }]),
    ];
    const drones = rounds.map((r) => {
      const g = new THREE.Group();
      g.name = 'contact-drone';
      g.add(new THREE.Mesh(keep(new THREE.SphereGeometry(0.05, 12, 8).translate(0, -0.2, 0.3)), pink));
      inRoom('post', g);
      return { g, ...r };
    });
    // (each drone’s parcel slung under it, and a stack of them by the sorting bench, the box Poly Haven’s)
    postReady.push(
      load(own('parcel', tier))
        .then((gltf) => {
          const got = gltf && partsOf(gltf.scene);
          if (!got) return;
          for (const d of drones)
            for (const part of got.parts) {
              const mesh = new THREE.Mesh(keep(part.geometry), keep(part.material));
              mesh.scale.setScalar(0.7);
              mesh.position.y = -0.85;
              d.g.add(mesh);
            }
        })
        .catch(() => null),
      placed('parcel', 'post', [
        { x: P.x1 - 2.6, y: 0, z: P.z1 - 1.3, yaw: 0.2 },
        { x: P.x1 - 2.15, y: 0, z: P.z1 - 1.25, yaw: -0.3 },
        { x: P.x1 - 2.4, y: 0.339, z: P.z1 - 1.3, yaw: 0.9, s: 0.9 },
        { x: P.x1 - 3.1, y: 0, z: P.z1 - 1.2, yaw: 1.4, s: 0.8 },
      ]),
      // (postcards on each tube head’s shelf, laid flat, waiting to go)
      placed(
        'postcards',
        'post',
        heads.map((h, i) => ({ x: h.x + (i % 2 ? 0.05 : -0.05), y: 1.075, z: h.z - 0.35 + 0.5, yaw: (i - 1) * 0.25, tilt: -Math.PI / 2, s: 0.55 })),
      ),
    );
    postReady.push(
      load(DRONE)
        .then((gltf) => {
          const got = gltf && partsOf(gltf.scene);
          if (!got) return;
          const k = 1 / got.size[1];
          for (const d of drones)
            for (const part of got.parts) {
              const mesh = new THREE.Mesh(keep(part.geometry), keep(part.material));
              mesh.scale.setScalar(k);
              mesh.position.y = -0.3;
              d.g.add(mesh);
            }
        })
        .catch(() => null),
      load(OWL)
        .then((gltf) => {
          const got = gltf && partsOf(gltf.scene);
          if (!got) return;
          const k = 0.5 / got.size[1];
          for (const part of got.parts) {
            const mesh = new THREE.Mesh(keep(part.geometry), keep(part.material));
            mesh.scale.setScalar(k);
            mesh.position.set(P.x0 + 7.6, 2.2, P.z1 - 1.25);
            mesh.rotation.y = Math.PI;
            mesh.name = 'contact-owl';
            inRoom('post', mesh);
          }
        })
        .catch(() => null),
    );
    steps.push((dt, t) => {
      if (!shows('post')) return;
      for (const d of drones) {
        const a = t * d.speed + d.phase;
        d.g.position.set(d.x + Math.cos(a) * d.rx, d.y + Math.sin(t * 1.3 + d.phase) * 0.12, d.z + Math.sin(a) * d.rz);
        // (its nose along its way, leaning into the turn)
        d.g.rotation.set(0, Math.atan2(-Math.sin(a) * d.rx * Math.sign(d.speed), Math.cos(a) * d.rz * Math.sign(d.speed)), Math.sin(a * 2) * 0.06);
      }
    });
  }

  // ── the listening post: the desk under its panel (the radio, the lamp), the wall of scopes ──
  {
    const N = B.listen;
    const at = listenDesk(N);
    rowReady.push(
      placed('desk', 'listen', [{ x: at.x, y: 0, z: at.z, yaw: -Math.PI / 2 }]),
      placed('radio', 'listen', [{ x: at.x + 0.05, y: 0.787, z: at.z - 0.35, yaw: -Math.PI / 2 }]),
      placed('desklamp', 'listen', [{ x: at.x + 0.1, y: 0.787, z: at.z + 0.75, yaw: -Math.PI / 2 - 0.5, s: 0.8 }]),
      placed('postcards', 'listen', [{ x: at.x - 0.1, y: 0.79, z: at.z + 0.25, yaw: -Math.PI / 2 + 0.2, tilt: -Math.PI / 2, s: 0.5 }]),
    );
  }
  {
    const N = B.listen;
    const cols = 7;
    const rows = 2;
    const [w, h] = [N.x1 - N.x0 - 2.6, 3.1];
    const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    if (canvas) {
      canvas.width = low ? 512 : 1024;
      canvas.height = Math.round((canvas.width * h) / w);
      const ctx = canvas.getContext('2d');
      const texture = keep(new THREE.CanvasTexture(canvas));
      texture.colorSpace = THREE.SRGBColorSpace;
      const [x, y, z] = [(N.x0 + N.x1) / 2, 2.75, N.z0 + 0.86];
      inRoom('listen', one([block(w + 0.3, h + 0.3, 0.1, x, y - h / 2 - 0.15, z - 0.07)], dark, 'contact-scopes-frame'));
      const wall = new THREE.Mesh(keep(new THREE.PlaneGeometry(w, h)), keep(new THREE.MeshBasicMaterial({ map: texture, toneMapped: false })));
      wall.position.set(x, y, z);
      wall.name = 'contact-scopes';
      inRoom('listen', wall);
      const cw = canvas.width / cols;
      const ch = canvas.height / rows;
      const names = worlds.map((b) => words[`embassy-${b.id}`]?.panel.title ?? b.id);
      const draw = (t) => {
        ctx.fillStyle = '#05070c';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.font = `600 ${Math.round(ch * 0.085)}px "JetBrains Mono", ui-monospace, monospace`;
        ctx.textBaseline = 'top';
        for (let i = 0; i < cols * rows; i++) {
          const [ox, oy] = [(i % cols) * cw, Math.floor(i / cols) * ch];
          const b = worlds[i];
          const hue = b?.accent ?? accent;
          ctx.strokeStyle = 'rgba(160, 190, 230, 0.14)';
          ctx.lineWidth = 1;
          ctx.strokeRect(ox + 4.5, oy + 4.5, cw - 9, ch - 9);
          ctx.beginPath();
          for (let k = 1; k < 4; k++) {
            ctx.moveTo(ox + 5, oy + (ch * k) / 4);
            ctx.lineTo(ox + cw - 5, oy + (ch * k) / 4);
            ctx.moveTo(ox + (cw * k) / 4, oy + 5);
            ctx.lineTo(ox + (cw * k) / 4, oy + ch - 5);
          }
          ctx.stroke();
          ctx.fillStyle = hue;
          ctx.fillText(b ? names[i] : 'All channels', ox + 12, oy + 11, cw - 24);
          // (a world tuned at the dial: locked, its trace steady)
          const held = b && doing?.seen?.('use', `tune-${b.id}`);
          if (held) {
            ctx.textAlign = 'right';
            ctx.fillText('● LOCKED', ox + cw - 12, oy + ch - 11 - ch * 0.085);
            ctx.textAlign = 'left';
          }
          // (each world its own carrier, beat and drift; the last scope their sum)
          ctx.strokeStyle = hue;
          ctx.lineWidth = 2;
          ctx.beginPath();
          const f = 2 + ((i * 7) % 5);
          for (let px = 6; px <= cw - 6; px += 3) {
            const u = px / cw;
            const env = Math.sin(u * Math.PI) * (held ? 0.9 : 0.55 + 0.45 * Math.sin(t * (0.6 + (i % 4) * 0.21) + i));
            const yv = b ? Math.sin(u * f * TAU + t * (2 + (i % 3))) * 0.6 + Math.sin(u * (f * 2.7 + 1) * TAU - t * 3.1 + i) * 0.3 : Math.sin(u * 3 * TAU + t * 2) * 0.4 + Math.sin(u * 7 * TAU - t * 3) * 0.3 + Math.sin(u * 13 * TAU + t * 5) * 0.2;
            const py = oy + ch * 0.56 + yv * env * ch * 0.3;
            if (px === 6) ctx.moveTo(ox + px, py);
            else ctx.lineTo(ox + px, py);
          }
          ctx.stroke();
        }
        texture.needsUpdate = true;
      };
      draw(0);
      let last = 0;
      steps.push((dt, t) => {
        if (!shows('listen') || t - last < (low ? 0.2 : 0.09)) return;
        last = t;
        draw(t);
      });
    }
  }

  // ── the observation deck: the telescope ──
  {
    const D = B.deck;
    const [x, z] = [D.x1 - 3.4, D.z0 + 3.4];
    const legs = [cyl(0.09, 0.11, 0.2, x, 1.25, z, 16)];
    for (let i = 0; i < 3; i++) legs.push(rod(v3(x, 1.3, z), v3(x + Math.cos((i / 3) * TAU + 0.5) * 0.62, 0, z + Math.sin((i / 3) * TAU + 0.5) * 0.62), 0.035));
    inRoom('deck', one(legs, dark, 'contact-telescope-stand'));
    const scope = new THREE.Group();
    scope.position.set(x, 1.5, z);
    scope.scale.setScalar(1.4);
    scope.add(one([cyl(0.13, 0.1, 1.7, 0, -0.6).rotateX(Math.PI / 2), cyl(0.16, 0.16, 0.16, 0, 1.02).rotateX(Math.PI / 2), cyl(0.045, 0.06, 0.3, 0, -0.9).rotateX(Math.PI / 2), cyl(0.035, 0.035, 0.55, 0.19, -0.1).rotateX(Math.PI / 2), new THREE.TorusGeometry(0.125, 0.02, 8, 24).translate(0, 0, 0.3), new THREE.TorusGeometry(0.115, 0.02, 8, 24).translate(0, 0, -0.25)], brass, 'contact-telescope'));
    scope.add(one([cyl(0.07, 0.07, 0.34, 0, -0.34, 0, 16), new THREE.SphereGeometry(0.1, 16, 12).translate(0, -0.36, 0)], dark, 'contact-telescope-mount'));
    scope.add(one([new THREE.TorusGeometry(0.15, 0.015, 8, 24).translate(0, 0, 1.19)], pink, 'contact-telescope-ring'));
    inRoom('deck', scope);
    // (a pair of binoculars left on the rail of the north glass)
    rowReady.push(placed('binoculars', 'deck', [{ x: D.x1 - 6.5, y: 1.1, z: D.z0 + 1.08, yaw: 0.4, s: 1.3 }]));
    steps.push((dt, t) => {
      if (!shows('deck')) return;
      // (it looks out of the east glass, up a little, following something slow)
      scope.rotation.set(-0.3 + Math.sin(t * 0.13) * 0.08, Math.PI / 2 - 0.35 + Math.sin(t * 0.09) * 0.25, 0, 'YXZ');
    });
  }

  let clock = 0;
  return {
    ready: Promise.all([...rowReady, ...postReady]).then(() => undefined),
    update(dt) {
      clock += dt;
      // (the words sent while the sheet was up go once the post room is in sight again)
      if (shows('post')) for (const slot of outbox.take()) probe.send(slot);
      for (const step of steps) step(dt, clock);
    },
    // E at a tube head: its channel is the one the sheet opens on (the sheet is the spot’s, homeDo.js)
    use(spot) {
      if (spot?.use?.startsWith('tube-')) outbox.pick(spot.use.slice(5));
      return undefined;
    },
  };
}
