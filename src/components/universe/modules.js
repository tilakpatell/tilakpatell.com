// The parts fitted in the hangar (outfit.js), bolted on to a ship as if the
// yard that built it had: at the real model's hardpoints (moduleMounts.js),
// in the hull's own skin (its panels, rivets, grime and satin paint:
// hulls.js's panelMaps, which a paint job recolours with the hull, through
// livery.js), sized to the ship, and held on the way a part is (a pylon
// under a wing, a saddle and straps on a flat side, a flange on top), then
// settled flush on whatever hull the ship has (moduleSeat.js). In the
// ship's own frame (BUILT units, nose −z: shipModels.js puts them in with
// the ship). Chrome stays chrome, glass stays glass and Cap's shield stays
// Cap's. A part just fitted swings into place, and its lights come up and
// die down smoothly.
//
// buildModules(kind, loadout, engines, { fresh, mounts, tiers, ink }) → { group,
//   nozzles (where the boosters' exhaust leaves from, for scene.js's
//   plumes), boosterColor, flame (how much longer the main exhaust burns,
//   boosting), muzzles (where the shots leave from, in turn), fit (the skin's
//   paint fit, for livery.js), seat(hull), fire(), update(dt, { throttle,
//   boost, turn, climb }), dispose() }
// fresh: the slots just fitted, which ease in. mounts: a garage build's
// hardpoints (shipyard/parts.js), in place of the ship's own. tiers: the
// ship's core systems (ships/), the ones that show: cargo pods under its
// flanks from the hold's Mk III and a turning scanner dish on its starboard
// side from the scanner's (ships/looks.js's SHOWS_FROM), bigger at Mk V;
// nothing at Mk I, so a ship as it comes draws as it always did. ink: the
// renderer's line (lib/three/ink.js's inkHull, or inkNodes.js's: shipModels
// gives the one its world draws with), round each part on a ship the show draws.
// seat(hull): settles each part on the meshes under hull (the model, once
// it's mounted; the stand-in before), shipModelsCore's to call.
//
// A part outfit.js has drawn as another's (its `look`) is drawn as that
// one, unless it has a model of its own here (OWN_LOOKS).

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { paintMaterial, panelMaps, turned } from './hulls';
import { SKINS, mountsFor } from './moduleMounts';
import { createSeat } from './moduleSeat';
import { STOCK, partById } from './outfit';
import { SHOWS_FROM, partScale } from './ships/looks';

// the parts with a model of their own here, though outfit.js gives them another's look
export const OWN_LOOKS = {
  booster: ['iondrive'],
  thrusters: ['gyro'],
  guns: ['burst', 'incom'],
  shields: ['ablative'],
  fins: ['canards', 'council'],
  secondary: ['ion', 'flak', 'darkmatter', 'energon'],
  ordnance: ['missiles', 'mk2', 'seismic', 'crystal'],
};
// the colours the boosters' exhaust burns
const BOOSTER_COLOR = { srb: '#ffb15c', iondrive: '#7ccaff', repulsor: '#a8eeff', portal: '#7dff5c' };
// each secondary's light, at its emitter's mouth
// and the kind of fire each is (engines.js's FLAME_STYLES): a solid rocket boils, an ion drive is a needle
// A ship that burns something of its own burns it in whatever's strapped to
// it: Rick's cruiser runs on portal fluid, so its rockets and pipes are green.
const FUEL = { cruiser: '#7dff9a' };
const BOOSTER_STYLE = { srb: 'rocket', iondrive: 'ion', repulsor: 'pulse', portal: 'plasma' };
const SECOND_COLOR = { ion: '#7ec8ff', flak: '#ffb347', darkmatter: '#9a6bff', energon: '#ff6fd8' };
const EASE_IN = 0.45; // seconds a part takes to swing into place
// the ink round a part on a ship the show draws: its hull's line, as wide
// (cruiser3dCore's 0.036 of the ink shipModels builds it with, LENGTH / 2.7)
const INK_WIDTH = (0.036 * 0.26) / 2.7;
const INK_COLOR = 0x1b1424;
const UVS = 9; // (the skin repeats every 1/9 of a unit: plates the size the hull's are)

// a skin's texture coordinates, projected from whichever way each face looks,
// so the panels land at one size on any shape, as they do on the hull
function boxUV(g) {
  const p = g.attributes.position;
  const uv = new Float32Array(p.count * 2);
  const n = new THREE.Vector3();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const put = (i) => {
    const x = Math.abs(n.x);
    const y = Math.abs(n.y);
    const z = Math.abs(n.z);
    const [u, v] = x >= y && x >= z ? [p.getZ(i), p.getY(i)] : y >= z ? [p.getX(i), p.getZ(i)] : [p.getX(i), p.getY(i)];
    uv[i * 2] = u * UVS;
    uv[i * 2 + 1] = v * UVS;
  };
  if (g.index) {
    if (!g.attributes.normal) g.computeVertexNormals();
    for (let i = 0; i < p.count; i++) {
      n.fromBufferAttribute(g.attributes.normal, i);
      put(i);
    }
  } else {
    for (let i = 0; i + 2 < p.count; i += 3) {
      a.fromBufferAttribute(p, i);
      b.fromBufferAttribute(p, i + 1);
      c.fromBufferAttribute(p, i + 2);
      n.subVectors(c, b).cross(a.sub(b));
      for (let k = 0; k < 3; k++) put(i + k);
    }
  }
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

// geometries placed by [geometry, position, rotation, scale], merged into one
function merge(list) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const geos = list.map(([geo, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]]) => {
    m.compose(new THREE.Vector3(...pos), q.setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale));
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    geo.dispose();
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    return g.applyMatrix4(m);
  });
  const merged = mergeGeometries(geos);
  for (const g of geos) g.dispose();
  return merged;
}
// both sides of a part given for +x (each side's own geometry, so the
// mirrored side isn't wound inside out)
const both = (list) => [...list, ...list.map(([g, [x, y, z] = [0, 0, 0], [rx, ry, rz] = [0, 0, 0], s]) => [g.clone(), [-x, y, z], [rx, -ry, -rz], s])];
const rounded = (w, h, d, r = Math.min(w, h, d) * 0.3) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, Math.min(w, h, d) / 2 - 1e-6));
const tube = (r, len, seg = 32) => new THREE.CylinderGeometry(r, r, len, seg); // (stood on y)
const LAY = [Math.PI / 2, 0, 0]; // (a CylinderGeometry laid along z, its top toward +z)
// a geometry's mirror across the ship's middle (x → −x), wound the right way out
function mirrorX(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    p.setX(i, -p.getX(i));
    if (n) n.setX(i, -n.getX(i));
  }
  // (flipped, each triangle's turn reverses: swap its second and third corners)
  for (const a of [p, n, uv].filter(Boolean)) {
    for (let i = 0; i + 2 < a.count; i += 3) {
      for (let k = 0; k < a.itemSize; k++) {
        const t = a.getComponent(i + 1, k);
        a.setComponent(i + 1, k, a.getComponent(i + 2, k));
        a.setComponent(i + 2, k, t);
      }
    }
  }
  return g;
}
// a geometry already placed, and its mirror, as one
const pairOf = (geo) => {
  const g = mergeGeometries([geo, mirrorX(geo)]);
  geo.dispose();
  return g;
};
// a geometry moved by a matrix (a pod's, a fin's), for a group of pieces built in its own frame
const moved = (geo, matrix) => geo.applyMatrix4(matrix);
const frame = (pos, rot = [0, 0, 0]) => new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(1, 1, 1));
const at3 = (matrix, p) => new THREE.Vector3(...p).applyMatrix4(matrix).toArray();

export function buildModules(kind, loadout = {}, engines = [], { fresh = [], mounts = null, tiers = null, ink = null } = {}) {
  // a part with a model of its own here is drawn as it; one with none as the one it borrows the look of (outfit.js's `look`)
  const looks = (slot) => (OWN_LOOKS[slot]?.includes(loadout[slot]) ? loadout[slot] : (partById(slot, loadout[slot])?.look ?? loadout[slot]));
  const at = mountsFor(kind, mounts); // (a garage build brings its hull's own)
  const fire = (colour) => (colour ? (FUEL[kind] ?? colour) : colour); // (what a part's exhaust is lit as on this ship)
  const skinKey = mounts ? 'build' : SKINS[kind] ? kind : 'build';
  const skin = SKINS[skinKey];
  const u = at.u;
  const group = new THREE.Group();
  group.name = 'modules';
  const made = []; // materials and geometries to dispose
  const glows = []; // { mat, color, idle, hot, by, now }: brighter as it boosts (or fires)
  const vanes = [];
  const nozzles = [];
  const radii = []; // each nozzle's mouth, in step with `nozzles` (null: shipExhaust's guess)
  const muzzles = [];
  const easing = []; // { holder, age }: the parts just fitted, swinging into place
  const spinners = []; // (the scanner's dish and the gyros' rings, turning)
  const seats = {}; // slot → { dir, embed, key }: which way its hull is
  const ports = {}; // slot → the exhausts' and muzzles' places, moved with it as it's seated
  let flame = 1;
  let slot = null; // the slot whose part is being built (its meshes go in its own holder)
  const holders = {};

  // the hull's own skin, shared by every part on ships of a kind (none in Node: the tests'; none on a
  // ship the show draws, whose parts are flat paint with its line round them)
  const toon = Boolean(skin.toon);
  const maps = toon || typeof document === 'undefined' ? null : panelMaps(`part-${skinKey}`, skin);
  const mat = (m) => (made.push(m), m);
  const skinned = (color, roughness, metalness) =>
    toon
      ? new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0.02 })
      : paintMaterial(maps ? { color, map: maps.map, normalMap: maps.normalMap, normalScale: new THREE.Vector2(0.45, 0.45), roughnessMap: maps.roughnessMap, roughness, metalness } : { color, roughness, metalness });
  const worn = skin.grime > 0.3; // (the Falcon's and the RV's chrome isn't new)
  const metal = mat(skinned(maps ? '#ffffff' : skin.base, 0.62, 0.18)); // (the hull's panels: takes the paint)
  const band = mat(skinned(skin.trim, 0.55, 0.15)); // (its markings: takes the trim)
  const dark = mat(new THREE.MeshStandardMaterial({ color: toon ? '#41454c' : '#2b2d32', roughness: toon ? 0.85 : 0.55, metalness: toon ? 0.05 : 0.55, ...(maps ? { roughnessMap: maps.roughnessMap, normalMap: maps.normalMap, normalScale: new THREE.Vector2(0.3, 0.3) } : {}) }));
  const chrome = mat(toon ? new THREE.MeshStandardMaterial({ color: '#eef1f4', roughness: 0.35, metalness: 0.4 }) : new THREE.MeshStandardMaterial({ color: worn ? '#d8d6d0' : '#f4f4f4', roughness: worn ? 0.24 : 0.12, metalness: 1 }));
  const glass = mat(new THREE.MeshStandardMaterial({ color: '#bfffd0', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.32, depthWrite: false }));
  const ceramic = mat(new THREE.MeshStandardMaterial({ color: '#3d3935', roughness: 0.86, metalness: 0.05, ...(maps ? { roughnessMap: maps.roughnessMap } : {}) }));
  const add = (geo, material, { noPaint = false } = {}) => {
    if (material === metal || material === band || material === dark) boxUV(geo);
    const mesh = new THREE.Mesh(geo, material);
    if (noPaint) mesh.userData.noPaint = true;
    made.push(geo);
    holders[slot].add(mesh);
    return mesh;
  };
  const glow = (geo, color, { idle = 0.4, hot = 3, by = 'boost', additive = true } = {}) => {
    const m = mat(new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: additive, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: !additive, side: THREE.DoubleSide }));
    glows.push({ mat: m, color: new THREE.Color(color), idle, hot, by, now: idle });
    return add(geo, m);
  };
  const begin = (s) => {
    slot = s;
    holders[s] = new THREE.Group();
    holders[s].name = s;
  };
  const seatAs = (dir, embed = 0.0012) => (seats[slot] = { dir, embed, key: `${looks(slot)}` });
  // (`r`: the mouth's own radius, so a booster's flame is as wide as what it burns out of)
  const port = (list, p, r = null) => {
    if (list === nozzles) radii.push(r);
    list.push(p);
    (ports[slot] ??= []).push(p);
  };

  const [px, py, pz, plen, pr, yaw = 0] = at.pod;
  const podM = frame([px, py, pz], [0, yaw, 0]);
  // how a pod holds on, in its own frame (x out, y up, z back): a pylon up to a wing, a saddle in to a side, a cradle down
  const holdOn = (L, r, style = at.podSeat) => {
    if (style === 'up') return [[rounded(r * 0.42, r * 1.25, L * 0.42, r * 0.16), [0, r * 1.15, -L * 0.04]]];
    if (style === 'down')
      return [
        [rounded(r * 1.3, r * 0.7, L * 0.12, r * 0.2), [0, -r * 0.95, -L * 0.22]],
        [rounded(r * 1.3, r * 0.7, L * 0.12, r * 0.2), [0, -r * 0.95, L * 0.22]],
      ];
    return [[rounded(r * 0.9, r * 1.25, L * 0.56, r * 0.22), [-r * 0.98, 0, -L * 0.04]]];
  };
  const straps = (L, r) => [-0.24, 0.2].map((f) => [new THREE.TorusGeometry(r * 1.04, r * 0.09, 8, 36), [0, 0, L * f]]);
  const podSeatDir = at.podSeat === 'in' ? 'in' : at.podSeat === 'down' ? 'down' : 'up';
  // a list of pieces in the pod's frame, merged onto the ship (both sides)
  const onPods = (list, material, o) => add(pairOf(moved(merge(list), podM)), material, o);
  const podGlow = (geo, color, o) => glow(pairOf(moved(merge([[geo]]), podM)), color, o);

  // Boosters
  begin('booster');
  const booster = looks('booster');
  if (booster === 'srb') {
    // a solid rocket either side: an ogive nose, the casing in segments with
    // its field joints raised, a band behind the nose, the skirt flaring to
    // the bell, held on by a pylon, a saddle or a cradle as the ship takes it
    const L = plen;
    const r = pr;
    const body = turned(
      [
        [0, -L / 2],
        [r * 0.18, -L / 2 + L * 0.012],
        [r * 0.5, -L / 2 + L * 0.05],
        [r * 0.8, -L / 2 + L * 0.11],
        [r * 0.96, -L / 2 + L * 0.18],
        [r, -L / 2 + L * 0.24],
        [r, L / 2 - L * 0.14],
        [r * 1.06, L / 2 - L * 0.1],
        [r * 1.13, L / 2 - L * 0.04],
        [r * 1.13, L / 2 - L * 0.015],
        [r * 0.9, L / 2],
      ],
      32,
    );
    onPods([[body], ...holdOn(L, r)], metal);
    onPods([-0.04, 0.12, 0.28].map((f) => [tube(r * 1.03, L * 0.014, 32), [0, 0, L * f], LAY]), dark);
    onPods([[tube(r * 1.012, L * 0.06, 32), [0, 0, -L * 0.2], LAY]], band);
    if (at.podSeat === 'in') onPods(straps(L, r), dark);
    const bell = turned(
      [
        [r * 0.45, 0],
        [r * 0.6, L * 0.05],
        [r * 0.8, L * 0.1],
        [r * 0.76, L * 0.105],
        [r * 0.56, L * 0.055],
        [r * 0.4, L * 0.01],
      ],
      28,
    );
    onPods([[bell, [0, 0, L / 2 - L * 0.01]]], dark);
    podGlow(new THREE.CircleGeometry(r * 0.58, 24).translate(0, 0, L / 2 + L * 0.085), fire(BOOSTER_COLOR.srb), { idle: 0, hot: 3 });
    // (at the bell's own mouth, where its glow is: a flame that starts past it hangs off the pod)
    const end = at3(podM, [0, 0, L / 2 + L * 0.085]);
    port(nozzles, end, r * 0.58);
    port(nozzles, [-end[0], end[1], end[2]], r * 0.58);
    seatAs(podSeatDir, at.podSink ?? 0.0012);
  } else if (booster === 'iondrive') {
    // one long ion engine slung under the belly: an intake, the housing, a
    // ribbed cooling section, and the grid at its end glowing blue
    const L = plen * 1.2;
    const R = pr * 1.2;
    const [bx, by, bz] = at.belly;
    const z0 = bz + L * 0.12;
    const housing = turned(
      [
        [R * 0.62, -L / 2],
        [R * 0.86, -L / 2 + L * 0.04],
        [R, -L / 2 + L * 0.12],
        [R, L / 2 - L * 0.2],
        [R * 1.08, L / 2 - L * 0.08],
        [R * 1.08, L / 2 - L * 0.01],
        [R * 0.96, L / 2],
      ],
      36,
    );
    add(merge([[housing, [bx, by - R * 0.4, z0]], [rounded(R * 0.55, R * 1.7, L * 0.5, R * 0.16), [bx, by + R * 0.75, z0 - L * 0.05]], [rounded(R * 1.4, R * 0.25, L * 0.62, R * 0.1), [bx, by + R * 1.5, z0 - L * 0.05]]]), metal);
    add(merge([[turned([[0, -L * 0.02], [R * 0.55, 0], [R * 0.62, L * 0.02]], 32), [bx, by - R * 0.4, z0 - L / 2 + L * 0.01]], ...[0.05, 0.11, 0.17, 0.23, 0.29].map((f) => [tube(R * 1.03, L * 0.012, 32), [bx, by - R * 0.4, z0 + L * f], LAY])]), dark);
    add(merge([[tube(R * 1.01, L * 0.05, 36), [bx, by - R * 0.4, z0 - L * 0.24], LAY]]), band);
    glow(new THREE.CircleGeometry(R * 0.86, 32).translate(bx, by - R * 0.4, z0 + L / 2 + 0.0004), fire(BOOSTER_COLOR.iondrive), { idle: 0.9, hot: 3.2 });
    add(merge([-1, 0, 1].flatMap((k) => [[rounded(R * 1.7, R * 0.07, R * 0.06, R * 0.02), [bx, by - R * 0.4 + k * R * 0.45, z0 + L / 2 + 0.0008]], [rounded(R * 0.07, R * 1.7, R * 0.06, R * 0.02), [bx + k * R * 0.45, by - R * 0.4, z0 + L / 2 + 0.0008]]])), dark);
    port(nozzles, [bx, by - R * 0.4, z0 + L / 2 + 0.0004], R * 0.86);
    seatAs('up');
  } else if (booster === 'repulsor') {
    // a domed disc under either flank, its face lit down in rings, vanes across it
    const r = pr * 1.7;
    const [cx, cy, cz] = [px - (at.podSeat === 'in' ? pr * 1.8 : 0), py - (at.podSeat === 'in' ? pr * 0.9 : 0), pz];
    const disc = turned(
      [
        [0, pr * 0.62],
        [r * 0.55, pr * 0.55],
        [r * 0.92, pr * 0.2],
        [r * 1.02, 0],
        [r, -pr * 0.3],
        [r * 0.9, -pr * 0.42],
        [0, -pr * 0.42],
      ],
      40,
    );
    add(merge(both([[disc, [cx, cy, cz], [-Math.PI / 2, 0, 0]]])), metal);
    add(merge(both([[new THREE.TorusGeometry(r * 0.8, pr * 0.1, 10, 48), [cx, cy - pr * 0.44, cz], [Math.PI / 2, 0, 0]], ...[0, 1, 2].map((i) => [rounded(r * 1.5, pr * 0.08, pr * 0.16, pr * 0.03), [cx, cy - pr * 0.47, cz], [0, (i * Math.PI) / 3, 0]])])), dark);
    glow(merge(both([[new THREE.RingGeometry(r * 0.25, r * 0.72, 40), [cx, cy - pr * 0.44, cz], [Math.PI / 2, 0, 0]]])), fire(BOOSTER_COLOR.repulsor), { idle: 0.6, hot: 3.4 });
    glow(merge(both([[new THREE.CircleGeometry(r * 0.16, 24), [cx, cy - pr * 0.43, cz], [Math.PI / 2, 0, 0]]])), '#ffffff', { idle: 0.8, hot: 2.4 });
    port(nozzles, [cx, cy - pr * 0.1, cz + r * 0.95]);
    port(nozzles, [-cx, cy - pr * 0.1, cz + r * 0.95]);
    seatAs('up');
  } else if (booster === 'portal') {
    // a glass tank of the green stuff either side, its core glowing, chrome
    // caps turned round its ends, clamped into a saddle or onto a pylon
    const r = pr * 1.1;
    const L = plen * 0.66;
    onPods([[new THREE.CapsuleGeometry(r, L - r * 2, 8, 32), [0, 0, 0], LAY]], glass, { noPaint: true });
    podGlow(new THREE.CapsuleGeometry(r * 0.72, L - r * 2, 6, 24).rotateX(Math.PI / 2), fire(BOOSTER_COLOR.portal), { idle: 0.6, hot: 2.2, additive: false });
    const cap = (dir) =>
      turned(
        dir < 0
          ? [
              [0, -r * 0.6],
              [r * 0.7, -r * 0.5],
              [r * 1.08, -r * 0.1],
              [r * 1.08, r * 0.3],
              [r * 0.95, r * 0.4],
            ]
          : [
              [r * 0.95, -r * 0.4],
              [r * 1.08, -r * 0.3],
              [r * 1.08, r * 0.2],
              [r * 0.8, r * 0.7],
              [r * 0.55, r * 0.95],
            ],
        32,
      );
    onPods([[cap(-1), [0, 0, -L / 2]], [cap(1), [0, 0, L / 2]]], chrome, { noPaint: true });
    onPods([...straps(L, r * 1.0), ...holdOn(L, r)], dark);
    podGlow(new THREE.CircleGeometry(r * 0.5, 24).translate(0, 0, L / 2 + r * 0.96), fire(BOOSTER_COLOR.portal), { idle: 0.2, hot: 3.2 });
    const end = at3(podM, [0, 0, L / 2 + r * 0.96]);
    port(nozzles, end, r * 0.5);
    port(nozzles, [-end[0], end[1], end[2]], r * 0.5);
    seatAs(podSeatDir, at.podSink ?? 0.0012);
  } else if (booster === 'afterburner') {
    // a turned collar round each engine, its petals out round the rim, lit inside, and the exhaust burning long out of it
    flame = 1.7;
    const R = at.ring;
    const ends = at.engines ?? engines;
    const collar = turned(
      [
        [R * 0.98, -R * 0.35],
        [R * 1.12, -R * 0.2],
        [R * 1.16, R * 0.3],
        [R * 1.04, R * 0.42],
        [R * 0.92, R * 0.1],
      ],
      36,
    );
    if (ends.length) {
      add(merge(ends.map(([x, y, z]) => [collar.clone(), [x, y, z]])), dark);
      add(merge(ends.flatMap(([x, y, z]) => Array.from({ length: 10 }, (_, i) => {
        const a = (i / 10) * Math.PI * 2;
        return [rounded(R * 0.34, R * 0.08, R * 0.5, R * 0.03), [x + Math.cos(a) * R * 1.08, y + Math.sin(a) * R * 1.08, z + R * 0.5], [0, 0, a + Math.PI / 2]];
      }))), metal);
      glow(merge(ends.map(([x, y, z]) => [new THREE.TorusGeometry(R * 0.96, R * 0.06, 8, 40), [x, y, z + R * 0.3]])), '#ffd9a8', { idle: 0, hot: 3 });
    }
    collar.dispose();
  }

  // Thrusters
  begin('thrusters');
  const thrusters = looks('thrusters');
  if (thrusters === 'rcs') {
    // a housing on a flange at each corner, a little bell out of each open face
    const blocks = [];
    const bells = [];
    const bell = () =>
      turned(
        [
          [u * 0.22, 0],
          [u * 0.34, u * 0.45],
          [u * 0.42, u * 0.6],
        ],
        16,
      );
    for (const [x, y, z] of at.corner) {
      blocks.push([rounded(u * 1.7, u * 1.1, u * 1.7, u * 0.3), [x, y + u * 0.75, z]], [rounded(u * 2.2, u * 0.3, u * 2.2, u * 0.1), [x, y + u * 0.15, z]]);
      bells.push([bell(), [x + u * 0.85, y + u * 0.75, z], [0, Math.PI / 2, 0]], [bell(), [x, y + u * 1.3, z], [-Math.PI / 2, 0, 0]], [bell(), [x, y + u * 0.75, z + (z < 0 ? -u * 0.85 : u * 0.85)], [0, z < 0 ? Math.PI : 0, 0]]);
    }
    add(merge(both(blocks)), metal);
    add(merge(both(bells)), dark);
    seatAs('down');
  } else if (thrusters === 'gyro') {
    // a gyro on each aft corner: a low housing, and in a glass dome a pair of gimbal rings turning round a lit core
    const [x, y, z] = at.corner[at.corner.length - 1];
    const base = turned(
      [
        [0, 0],
        [u * 1.5, 0],
        [u * 1.5, u * 0.35],
        [u * 1.15, u * 0.55],
        [0, u * 0.55],
      ],
      28,
    );
    add(merge(both([[base, [x, y, z], [-Math.PI / 2, 0, 0]]])), metal);
    add(merge(both([[new THREE.SphereGeometry(u * 1.1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), [x, y + u * 0.55, z]]])), glass, { noPaint: true });
    for (const sx of [1, -1]) {
      const rings = new THREE.Group();
      rings.position.set(sx * x, y + u * 1.05, z);
      const a = new THREE.Mesh(new THREE.TorusGeometry(u * 0.72, u * 0.08, 8, 32), dark);
      const b = new THREE.Mesh(new THREE.TorusGeometry(u * 0.58, u * 0.08, 8, 32), dark);
      a.rotation.x = Math.PI / 2 - 0.5;
      b.rotation.y = Math.PI / 2;
      made.push(a.geometry, b.geometry);
      rings.add(a, b);
      rings.userData.spin = 2.4 * sx;
      holders[slot].add(rings);
      spinners.push(rings);
    }
    glow(merge(both([[new THREE.SphereGeometry(u * 0.26, 16, 10), [x, y + u * 1.05, z]]])), '#9fe8ff', { idle: 1.1, hot: 1.8, additive: false });
    seatAs('down');
  } else if (thrusters === 'racing') {
    // chrome pipes, hot-rod style: out of the hull, sweeping back (or up the back), flared at the end along the pipe
    const [[x0, y0, z0], [x1, y1, z1]] = at.pipe;
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(x0 * 0.7, y0 + 0.004, z0 - 0.03), new THREE.Vector3(x0, y0, z0), new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2 - 0.002, (z0 + z1) / 2), new THREE.Vector3(x1, y1, z1)]);
    const R = u * 0.72;
    const pipe = new THREE.TubeGeometry(curve, 40, R, 16, false);
    const flare = turned(
      [
        [R, -R * 0.6],
        [R * 1.15, 0],
        [R * 1.45, R * 0.9],
        [R * 1.24, R * 0.96],
        [R * 0.92, R * 0.3],
      ],
      20,
    );
    const tangent = curve.getTangent(1);
    const turn = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), tangent));
    const rot = [turn.x, turn.y, turn.z];
    add(merge(both([[pipe], [flare, [x1, y1, z1], rot], [tube(R * 1.25, R * 1.2, 20), [x0, y0, z0], [Math.PI / 2, 0, 0]]])), chrome, { noPaint: true });
    const mouth = new THREE.Vector3(x1, y1, z1).addScaledVector(tangent, R * 0.5);
    glow(merge(both([[new THREE.CircleGeometry(R * 0.92, 20), mouth.toArray(), rot]])), fire('#ff8a3c'), { idle: 0.5, hot: 3 });
    const out = mouth.toArray();
    port(nozzles, out, R * 0.92);
    port(nozzles, [-out[0], out[1], out[2]], R * 0.92);
  } else if (thrusters === 'vector') {
    // a pair of rounded vanes at each engine's mouth, steering the blast (they swing with the stick), each on a hinge bracket off the nozzle's rim
    const R = at.ring;
    const ends = at.engines ?? engines;
    if (ends.length) add(merge(ends.flatMap(([x, y, z]) => [-1, 1].map((side) => [rounded(R * 0.5, R * 0.3, R * 0.7, R * 0.08), [x, y + side * R * 1.02, z + R * 0.12]]))), metal);
    for (const [x, y, z] of ends) {
      for (const side of [-1, 1]) {
        const vane = add(rounded(R * 1.7, R * 0.16, R * 1.05, R * 0.06), dark);
        vane.position.set(x, y + side * R * 0.95, z + R * 0.3); // (its front edge over the nozzle's rim)
        vane.userData.side = side;
        vanes.push(vane);
      }
    }
  }

  // Guns: a pair of barrels under the nose on a mount (cooled for the burst
  // lasers, a sensor on it for the Incom computer), or a slung cannon
  const twinAt = ([x, y, z], { cooled = false, sensor = false, len = at.gunLen } = {}) => {
    const r = u * 0.42;
    const barrel = turned(
      [
        [0.0, -len],
        [r, -len + len * 0.01],
        [r, -len + len * 0.13],
        [r * 0.8, -len + len * 0.15],
        [r * 0.8, -len * 0.2],
        [r * 1.1, -len * 0.16],
        [r * 1.1, 0.0],
        [0.0, len * 0.01],
      ],
      20,
    );
    add(merge(both([[barrel, [x, y, z]], [tube(r * 1.25, len * 0.06, 20), [x, y, z - len * 0.9], LAY]])), dark);
    add(merge(both([[rounded(u * 1.6, u * 1.3, len * 0.32, u * 0.3), [x, y + u * 0.2, z + len * 0.1]], [rounded(u * 0.7, u * 1.2, len * 0.24, u * 0.2), [x, y + u * 1.2, z + len * 0.1]]])), metal);
    if (cooled) add(merge(both([0.28, 0.36, 0.44, 0.52, 0.6].map((f) => [tube(r * 1.7, len * 0.012, 20), [x, y, z - len * f], LAY]))), dark);
    if (sensor) {
      add(merge(both([[tube(u * 0.5, u * 0.35, 20), [x, y + u * 1.0, z - len * 0.02]]])), dark);
      glow(merge(both([[new THREE.CircleGeometry(u * 0.32, 18), [x, y + u * 1.0, z - len * 0.02 - u * 0.36], [0, Math.PI, 0]]])), '#ff5a4d', { idle: 1.4, hot: 1.4, additive: false });
    }
    return [
      [x, y, z - len - 0.003],
      [-x, y, z - len - 0.003],
    ];
  };
  const fusionAt = ([x, y, z]) => {
    // Megatron's: a fat barrel slung under the belly, tapering to its muzzle, its coils lit purple
    const k = u / 0.0118; // (its sizes are the X-wing's: other ships' by their part size)
    const body = turned(
      [
        [0.0, -0.082 * k],
        [0.0105 * k, -0.081 * k],
        [0.0125 * k, -0.074 * k],
        [0.0145 * k, -0.05 * k],
        [0.017 * k, 0.02 * k],
        [0.0165 * k, 0.06 * k],
        [0.012 * k, 0.072 * k],
        [0.0, 0.074 * k],
      ],
      36,
    );
    add(merge([[body, [x, y - 0.017 * k, z]], [rounded(0.022 * k, 0.02 * k, 0.06 * k, 0.004 * k), [x, y, z + 0.02 * k]]]), metal);
    add(merge([[tube(0.0098 * k, 0.006 * k, 32), [x, y - 0.017 * k, z - 0.081 * k], LAY]]), dark);
    glow(merge([-0.045, -0.025, -0.005].map((dz, i) => [new THREE.TorusGeometry((0.0152 + i * 0.0006) * k, 0.0024 * k, 12, 48), [x, y - 0.017 * k, z + dz * k]])), '#b07cff', { idle: 1.2, hot: 1.2, by: 'fire' });
    glow(new THREE.CircleGeometry(0.0085 * k, 28).rotateX(Math.PI).translate(x, y - 0.017 * k, z - 0.0845 * k), '#c9a6ff', { idle: 1.5, hot: 1.5, by: 'fire' });
    return [[x, y - 0.017 * k, z - 0.088 * k]];
  };
  begin('guns');
  const guns = looks('guns');
  const shots = guns === 'fusion' ? fusionAt(at.belly) : guns === 'twin' || guns === 'burst' || guns === 'incom' ? twinAt(at.gun, { cooled: guns === 'burst', sensor: guns === 'incom' }) : [];
  for (const p of shots) port(muzzles, p);
  if (shots.length) seatAs('up');

  // the secondary: a pod either side under the wing roots, its emitter lit the weapon's colour
  begin('secondary');
  const second = loadout.secondary && loadout.secondary !== STOCK ? looks('secondary') : null;
  if (second) {
    const lit = SECOND_COLOR[second] ?? '#cfe2ff';
    const [x, y, z] = at.second;
    const r = u * 0.78;
    const L = u * 5.4;
    const pod = turned(
      [
        [r * 0.55, -L / 2],
        [r * 0.92, -L / 2 + L * 0.1],
        [r, -L / 2 + L * 0.2],
        [r, L / 2 - L * 0.2],
        [r * 0.7, L / 2 - L * 0.04],
        [0, L / 2],
      ],
      24,
    );
    add(merge(both([[pod, [x, y, z]], [rounded(r * 0.5, r * 1.3, L * 0.45, r * 0.15), [x, y + r * 1.1, z + L * 0.05]]])), metal);
    add(merge(both([[tube(r * 1.04, L * 0.06, 24), [x, y, z - L * 0.36], LAY], [tube(r * 0.62, L * 0.08, 20), [x, y, z - L / 2 - L * 0.03], LAY]])), dark);
    if (second === 'flak') add(merge(both([0, 1, 2].map((i) => [tube(r * 0.16, L * 0.22, 10), [x + Math.cos((i * 2 * Math.PI) / 3) * r * 0.32, y + Math.sin((i * 2 * Math.PI) / 3) * r * 0.32, z - L / 2 - L * 0.12], LAY]))), dark);
    if (second === 'energon') glow(merge(both([0.1, 0.22].map((f) => [new THREE.TorusGeometry(r * 1.08, r * 0.07, 8, 28), [x, y, z - L * f]]))), SECOND_COLOR.energon, { idle: 1.1, hot: 1.6, by: 'fire', additive: false });
    if (second === 'darkmatter') add(merge(both([[new THREE.SphereGeometry(r * 0.58, 20, 12), [x, y, z - L / 2 - L * 0.04]]])), glass, { noPaint: true });
    glow(merge(both([[new THREE.CircleGeometry(r * 0.5, 20), [x, y, z - L / 2 - L * 0.071], [0, Math.PI, 0]]])), lit, { idle: 1.2, hot: 2, by: 'fire', additive: false });
    seatAs('up');
  }

  // ordnance: slung on the belly behind the guns, each its own kind of launcher
  begin('ordnance');
  const ordnance = loadout.ordnance && loadout.ordnance !== STOCK ? looks('ordnance') : null;
  if (ordnance) {
    const [x, y, z] = at.rack;
    if (ordnance === 'missiles') {
      // a box launcher: six tubes in its face, their warheads showing
      const [w, h, d] = [u * 4.2, u * 2.2, u * 6];
      add(merge([[rounded(w, h, d, u * 0.4), [x, y - h / 2, z]], [rounded(w * 0.5, u * 0.8, d * 0.5, u * 0.2), [x, y + u * 0.3, z]]]), metal);
      const holes = [];
      const tips = [];
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < 2; j++) {
          const hx = x + (i - 1) * w * 0.3;
          const hy = y - h / 2 + (j - 0.5) * h * 0.46;
          holes.push([tube(u * 0.5, u * 0.5, 16), [hx, hy, z - d / 2 - u * 0.05], LAY]);
          tips.push([new THREE.ConeGeometry(u * 0.36, u * 0.7, 14), [hx, hy, z - d / 2 - u * 0.12], [-Math.PI / 2, 0, 0]]);
        }
      add(merge([...holes, [rounded(w * 1.04, u * 0.22, d * 0.94, u * 0.08), [x, y - h - u * 0.05, z]]]), dark);
      add(merge(tips), band);
    } else if (ordnance === 'mk2' || ordnance === 'heavy') {
      // a pair of fat torpedo tubes in a fairing, the torpedoes' noses at their mouths
      const r = u * 1.0;
      const L = u * 8;
      add(merge([[rounded(u * 2.6, u * 1.8, L * 0.8, u * 0.4), [x, y - u * 0.7, z]]]), metal);
      add(merge([-1, 1].map((s) => [tube(r, L, 24), [x + s * r * 1.1, y - r * 1.2, z], LAY])), dark);
      add(merge([-1, 1].map((s) => [turned([[0, -r * 1.6], [r * 0.6, -r * 1.1], [r * 0.86, -r * 0.4], [r * 0.86, 0]], 20), [x + s * r * 1.1, y - r * 1.2, z - L / 2 + r * 0.3]])), band);
    } else if (ordnance === 'seismic') {
      // a dropper at the tail: a flat housing, its charges in a row in the cradle under it, each with its light
      const zz = z + u * 3;
      add(merge([[rounded(u * 5, u * 1.3, u * 5.2, u * 0.4), [x, y - u * 0.65, zz]]]), metal);
      add(merge([-1.5, -0.5, 0.5, 1.5].map((k) => [new THREE.SphereGeometry(u * 0.78, 18, 12), [x + k * u * 1.15, y - u * 1.7, zz + u * 0.6]])), dark);
      glow(merge([-1.5, -0.5, 0.5, 1.5].map((k) => [new THREE.SphereGeometry(u * 0.16, 8, 6), [x + k * u * 1.15, y - u * 1.7, zz + u * 1.35]])), '#7fd0ff', { idle: 1.2, hot: 1.2, by: 'fire', additive: false });
    } else if (ordnance === 'crystal') {
      // a six-sided housing, three blue shards out of its face
      add(merge([[new THREE.CylinderGeometry(u * 1.6, u * 1.6, u * 5, 6), [x, y - u * 1.4, z], [Math.PI / 2, 0, Math.PI / 6]], [rounded(u * 1.8, u * 0.8, u * 3, u * 0.2), [x, y + u * 0.2, z]]]), metal);
      add(merge([[tube(u * 1.68, u * 0.4, 6), [x, y - u * 1.4, z - u * 2.4], [Math.PI / 2, 0, Math.PI / 6]]]), dark);
      glow(merge([0, 1, 2].map((i) => [new THREE.OctahedronGeometry(u * 0.62, 0), [x + Math.cos((i * 2 * Math.PI) / 3) * u * 0.7, y - u * 1.4 + Math.sin((i * 2 * Math.PI) / 3) * u * 0.7, z - u * 2.9], [0, 0, 0], [1, 1, 2.2]])), '#7fd8ff', { idle: 1.3, hot: 2, by: 'fire', additive: false });
    } else {
      // (a rack drawn as a gun: the slung cannon, below where a fusion primary hangs)
      fusionAt([x, y - u * 2, z]);
    }
    seatAs('up');
  }

  // Shields
  begin('shields');
  const shields = looks('shields');
  if (shields === 'reinforced' || shields === 'ablative') {
    const tiles = shields === 'ablative';
    if (at.belt) {
      // a round ship's: a belt round its rim either side, in plates (or the ablative's tiles), seams between
      const [R, y, h, mid, half] = at.belt;
      const n = tiles ? 9 : 5;
      for (const sx of [1, -1]) {
        const a0 = sx > 0 ? mid - half : -mid - half;
        const step = (half * 2) / n;
        for (let i = 0; i < n; i++) {
          const rows = tiles ? [-0.27, 0.27] : [0];
          for (const dy of rows) add(new THREE.CylinderGeometry(R, R, h * (tiles ? 0.46 : 1), 12, 1, true, a0 + i * step + 0.012, step - 0.024).translate(0, y + dy * h, 0), tiles ? ceramic : metal);
        }
        if (!tiles) add(new THREE.CylinderGeometry(R + 0.0006, R + 0.0006, h * 0.2, 40, 1, true, a0 + 0.02, half * 2 - 0.04).translate(0, y - h * 0.18, 0), band);
        add(new THREE.CylinderGeometry(R - 0.0006, R - 0.0006, h * 1.08, 40, 1, true, a0, half * 2).translate(0, y, 0), dark);
      }
    } else {
      // a flat side's: plates bolted along it in sections (or a grid of the ablative's tiles), a band down the middle
      const [x, y, z, len] = at.plate;
      const t = u * 0.5;
      const hgt = u * 3.2;
      const pieces = [];
      if (tiles) {
        for (let i = 0; i < 5; i++) for (const dy of [-0.26, 0.26]) pieces.push([rounded(t, hgt * 0.46, len / 5 - u * 0.12, u * 0.12), [x + t / 2, y + dy * hgt, z - len / 2 + (i + 0.5) * (len / 5)]]);
        add(merge(both(pieces)), ceramic);
      } else {
        for (let i = 0; i < 3; i++) pieces.push([rounded(t, hgt, len / 3 - u * 0.2, u * 0.16), [x + t / 2, y, z - len / 2 + (i + 0.5) * (len / 3)]]);
        add(merge(both(pieces)), metal);
        add(merge(both([[rounded(t * 0.4, hgt * 0.16, len * 0.96, u * 0.06), [x + t + t * 0.15, y - hgt * 0.18, z]]])), band);
      }
      seatAs('in');
    }
  } else if (shields === 'fastcharge') {
    // a pair of emitter nodes on turned masts, glowing
    const [x, y, z] = at.emitter;
    const mast = turned(
      [
        [0.0, 0.0],
        [u * 0.9, 0.0],
        [u * 0.9, u * 0.24],
        [u * 0.38, u * 0.48],
        [u * 0.26, u * 2.1],
        [0.0, u * 2.2],
      ],
      20,
    );
    add(merge(both([[mast, [x, y, z], [-Math.PI / 2, 0, 0]]])), dark);
    glow(merge(both([[new THREE.SphereGeometry(u * 0.85, 24, 16), [x, y + u * 2.7, z]]])), '#6fd3ff', { idle: 1.2, hot: 1.2 });
    add(merge(both([[new THREE.TorusGeometry(u * 1.12, u * 0.1, 8, 32), [x, y + u * 2.7, z], [Math.PI / 2, 0, 0]]])), chrome, { noPaint: true });
    seatAs('down');
  } else if (shields === 'vibranium') {
    // Cap's shield, lying on its back: dished, red, white, red, a blue middle and the star
    const [x, y, z, r, tip] = at.badge;
    const holder = new THREE.Group();
    holder.position.set(x, y, z);
    holder.rotation.x = -Math.PI / 2 + tip;
    holders[slot].add(holder);
    const dish = 0.35; // (how far the shield's face curves)
    const ring = (outer, inner, color) => {
      // a band of a shallow sphere: the shield's dish, its face out
      const R = r / Math.sin(dish);
      const geo = new THREE.SphereGeometry(R, 64, 4, 0, Math.PI * 2, Math.asin(Math.min(1, (inner * r) / R)), Math.asin(Math.min(1, (outer * r) / R)) - Math.asin(Math.min(1, (inner * r) / R)));
      geo.rotateX(Math.PI / 2).translate(0, 0, -R * Math.cos(dish) - 0.0006);
      const m = mat(new THREE.MeshStandardMaterial({ color, roughness: 0.32, metalness: 0.55, side: THREE.DoubleSide }));
      const mesh = new THREE.Mesh(geo, m);
      mesh.userData.noPaint = true;
      made.push(geo);
      holder.add(mesh);
    };
    ring(1, 0.8, '#b3191f');
    ring(0.8, 0.6, '#f1f1ee');
    ring(0.6, 0.4, '#b3191f');
    ring(0.4, 0, '#1f3e8f');
    const star = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = Math.PI / 2 + (i * Math.PI) / 5;
      const k = (i % 2 ? 0.15 : 0.37) * r;
      if (i === 0) star.moveTo(Math.cos(a) * k, Math.sin(a) * k);
      else star.lineTo(Math.cos(a) * k, Math.sin(a) * k);
    }
    const starGeo = new THREE.ExtrudeGeometry(star, { depth: r * 0.02, bevelEnabled: true, bevelThickness: r * 0.015, bevelSize: r * 0.012, bevelSegments: 2 });
    const starMesh = new THREE.Mesh(starGeo, mat(new THREE.MeshStandardMaterial({ color: '#f4f4f2', roughness: 0.3, metalness: 0.5 })));
    starMesh.position.z = r * 0.05;
    starMesh.userData.noPaint = true;
    made.push(starGeo);
    holder.add(starMesh);
    const rimGeo = new THREE.TorusGeometry(r, r * 0.05, 10, 64);
    const rim = new THREE.Mesh(rimGeo, chrome);
    rim.userData.noPaint = true;
    made.push(rimGeo);
    holder.add(rim);
    seatAs('down', 0.0004);
  }

  // Fins
  begin('fins');
  const fins = looks('fins');
  // an aerofoil: root chord c, height h, its leading edge swept; in its own frame (z along, y up)
  const finShape = (c, h, sweep = 0.55) => {
    const s = new THREE.Shape();
    s.moveTo(-c / 2, 0);
    s.lineTo(c / 2, 0);
    s.lineTo(c / 2 - c * 0.12, h * 0.94);
    s.quadraticCurveTo(c / 2 - c * 0.16, h, c / 2 - c * 0.3, h);
    s.lineTo(-c / 2 + c * sweep, h);
    s.quadraticCurveTo(-c / 2 + c * 0.2, h * 0.5, -c / 2, 0);
    return s;
  };
  const finGeo = (c, h, t, sweep) => new THREE.ExtrudeGeometry(finShape(c, h, sweep), { depth: t, bevelEnabled: true, bevelThickness: t * 0.5, bevelSize: t * 0.45, bevelSegments: 3, curveSegments: 14 }).translate(0, 0, -t / 2).rotateY(-Math.PI / 2);
  if (fins === 'fins' || fins === 'council') {
    // a fin either side of the tail, canted out, on a root fairing, a band near its tip and a light on it
    const council = fins === 'council';
    const [x, y, z] = at.fin;
    const k = at.finSize ?? 1; // (each ship's own: a saucer's are low, a fighter's taller)
    const c = u * k * (council ? 5.6 : 5.2);
    const h = u * k * (council ? 5.4 : 4.4);
    const cant = -(at.finCant ?? 0.3);
    const finM = frame([x, y, z], [0, 0, cant]);
    add(pairOf(moved(merge([[finGeo(c, h, u * 0.34, council ? 0.62 : 0.55)], [rounded(u * 0.9, u * 0.8, c * 1.05, u * 0.3)]]), finM)), metal);
    if (council) {
      // the Council's: a powered edge, lit portal green along its leading edge, a dark cap at its tip
      const lead = new THREE.LineCurve3(new THREE.Vector3(0, u * 0.3, -c / 2 + c * 0.05), new THREE.Vector3(0, h * 0.97, -c / 2 + c * 0.6));
      glow(pairOf(moved(merge([[new THREE.TubeGeometry(lead, 12, u * 0.16, 8, false)]]), finM)), '#7dffa0', { idle: 1, hot: 1.6, additive: false });
      add(pairOf(moved(merge([[rounded(u * 0.5, u * 0.5, c * 0.34, u * 0.2), [0, h, c * 0.03]]]), finM)), dark);
    } else {
      add(pairOf(moved(merge([[rounded(u * 0.42, u * 0.55, c * 0.42, u * 0.15), [0, h * 0.8, c * 0.12]]]), finM)), band);
    }
    // (the lights: green to starboard, red to port, as a ship's are)
    const lamp = (sx, color) => glow(moved(new THREE.SphereGeometry(u * 0.2, 10, 8).translate(0, h, c / 2 - c * 0.3), frame([sx * x, y, z], [0, 0, sx * cant])), color, { idle: 1.3, hot: 1.3, additive: false });
    lamp(1, '#5dff8a');
    lamp(-1, '#ff5d5d');
    seatAs('down');
  } else if (fins === 'canards') {
    // a small winglet either side of the nose, swept back, a touch of dihedral, on a fairing
    const [x, y, z] = at.canard;
    const span = u * 3.2;
    const s = new THREE.Shape();
    s.moveTo(0, -u * 1.5);
    s.lineTo(span, -u * 0.2);
    s.lineTo(span, u * 0.7);
    s.lineTo(0, u * 1.5);
    s.lineTo(0, -u * 1.5);
    const wing = new THREE.ExtrudeGeometry(s, { depth: u * 0.26, bevelEnabled: true, bevelThickness: u * 0.12, bevelSize: u * 0.1, bevelSegments: 2 }).translate(0, 0, -u * 0.13).rotateX(Math.PI / 2);
    const m = frame([x, y, z], [0, 0, 0.12]);
    add(pairOf(moved(merge([[wing], [rounded(u * 0.9, u * 0.8, u * 3.4, u * 0.3)]]), m)), metal);
    add(pairOf(moved(merge([[rounded(u * 0.4, u * 0.3, u * 1.2, u * 0.1), [span - u * 0.25, u * 0.05, u * 0.25]]]), m)), band);
    seatAs('in');
  }

  // the tiers that show: cargo pods slung under the boosters' line, banded in the trim
  begin('cargo');
  if ((tiers?.hold ?? 1) >= SHOWS_FROM.hold && at.pod) {
    const k = partScale(tiers.hold);
    const [x0, y, z, len, r] = at.pod;
    const x = at.podSeat === 'in' ? x0 - r * 1.6 : x0;
    const [w, h, l] = [r * 1.6 * k, r * 1.3 * k, len * 0.55 * k];
    const cy = y - r * 2.4;
    add(merge(both([[rounded(w, h, l), [x, cy, z]]])), metal);
    add(merge(both([[rounded(w * 1.05, h * 1.05, l * 0.1), [x, cy, z - l * 0.32]], [rounded(w * 1.05, h * 1.05, l * 0.1), [x, cy, z + l * 0.32]]])), band);
    seatAs('up');
  }
  // and a scanner dish on a short mast, starboard, turning as it flies
  begin('scanner');
  if ((tiers?.scanner ?? 1) >= SHOWS_FROM.scanner && at.emitter) {
    const k = partScale(tiers.scanner);
    const [x, y, z] = at.emitter;
    const R = 0.011 * k * (u / 0.0085);
    const mast = 0.008 * k * (u / 0.0085);
    add(merge([[tube(R * 0.12, mast), [x, y + mast / 2, z]]]), dark);
    const bowl = turned([[0, 0], [R * 0.5, R * 0.08], [R, R * 0.32], [R * 0.96, R * 0.36]], 32);
    const dish = add(merge([[bowl, [0, 0, 0], [-0.9, 0, 0]]]), metal);
    dish.position.set(x, y + mast, z);
    dish.userData.spin = 0.9;
    spinners.push(dish);
    seatAs('down');
  }
  slot = null;

  // each part in its own holder about its own middle, so it can swing in from there
  const box3 = new THREE.Box3();
  const mid = new THREE.Vector3();
  for (const [s, holder] of Object.entries(holders)) {
    if (!holder.children.length) continue;
    box3.setFromObject(holder);
    box3.getCenter(mid);
    for (const c of holder.children) c.position.sub(mid);
    holder.position.copy(mid);
    group.add(holder);
    if (fresh.includes(s)) {
      holder.scale.setScalar(0.001);
      easing.push({ holder, age: 0 });
    }
  }
  // the show's line round each part on a ship it draws: not round the lights,
  // nor round what turns as it flies (its line would stay where it was)
  if (toon && ink && typeof document !== 'undefined') {
    const lit = new Set(glows.map((g) => g.mat));
    const moving = new Set([...vanes, ...spinners.filter((sp) => sp.isMesh)]);
    for (const holder of Object.values(holders)) {
      if (!holder.parent) continue;
      const aside = holder.children.filter((c) => (c.isMesh && lit.has(c.material)) || moving.has(c));
      for (const c of aside) holder.remove(c);
      made.push(ink(holder, INK_WIDTH, { color: INK_COLOR }));
      for (const c of aside) holder.add(c);
    }
  }
  const seat = createSeat({ group, holders, seats, ports });

  let fired = 0;
  const back = (t) => {
    const c = 1.7;
    return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; // (eases out, a touch past, and settles)
  };
  return {
    group,
    nozzles,
    nozzleRadii: radii,
    muzzles,
    flame,
    // how livery.js reads the skin: a plain panel's luminance (its base's), the markings' saturation
    fit: { mid: skin.mid ?? 0.5, marks: [0.45, 0.65], keep: 0.03 },
    boosterColor: fire(BOOSTER_COLOR[booster] ?? (thrusters === 'racing' ? '#ff8a3c' : null)),
    boosterStyle: BOOSTER_STYLE[booster] ?? 'rocket',
    seat,
    // a shot's gone: the cannon's coils flare
    fire() {
      fired = 1;
    },
    // whether a part's still swinging in (so the page keeps drawing)
    get easing() {
      return easing.length > 0;
    },
    update(dt, { throttle = 0, boost = false, turn = 0, climb = 0 } = {}) {
      fired = Math.max(0, fired - dt * 4);
      const k = boost ? 1 : throttle * 0.35;
      const settle = 1 - Math.exp(-dt * 8); // (lights come up and die down, rather than snap)
      for (const g of glows) {
        const want = g.by === 'fire' ? g.idle * (1 + 2.2 * fired) : g.idle + (g.hot - g.idle) * k;
        g.now += (want - g.now) * (g.by === 'fire' ? 1 : settle);
        g.mat.color.copy(g.color).multiplyScalar(g.now);
        g.mat.visible = g.now > 0.01;
      }
      for (const sp of spinners) sp.rotation.y += dt * sp.userData.spin;
      for (const v of vanes) {
        v.rotation.x += (climb * 0.35 * v.userData.side - v.rotation.x) * settle;
        v.rotation.z += (-turn * 0.4 - v.rotation.z) * settle;
      }
      for (let i = easing.length - 1; i >= 0; i--) {
        const e = easing[i];
        e.age = Math.min(EASE_IN, e.age + dt);
        e.holder.scale.setScalar(Math.max(0.001, back(e.age / EASE_IN)));
        if (e.age >= EASE_IN) easing.splice(i, 1);
      }
    },
    dispose() {
      for (const m of made) m.dispose();
    },
  };
}
