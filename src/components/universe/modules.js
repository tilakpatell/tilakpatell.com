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
// Each slot has a station of its own on each ship (moduleMounts.js), so
// any parts go on together; where two belong together one makes room for
// the other (moduleMounts.js's chain): vanes on an afterburner's collar,
// tanks over the plating. Each weapon fires from its own part: the guns
// from their barrels, the secondary from its pods, the ordnance from its
// launcher.
//
// buildModules(kind, loadout, engines, { fresh, mounts, tiers, ink }) → { group,
//   nozzles (where the boosters' and the exhausts' fire leaves from, for
//   shipExhaust.js's plumes), nozzleColors, nozzleStyles and nozzleRadii (each
//   one's colour, kind of fire, engines.js's FLAME_STYLES, and mouth), boosterColor, boosterStyle,
//   flame (how much longer the main exhaust burns, boosting), muzzles (where
//   the guns' shots leave from, in turn), muzzlesFor(line) (a weapon line's:
//   weapons.js's primary, secondary or ordnance, its own part's mouths, else
//   the guns'), fit (the skin's paint fit, for livery.js), seat(hull),
//   fire(line), update(dt, { throttle, boost, turn, climb }), dispose() }
// fresh: the slots just fitted, which ease in. mounts: a garage build's
// hardpoints (shipyard/parts.js), in place of the ship's own. tiers: the
// ship's core systems (ships/), the ones that show: cargo pods at their
// station from the hold's Mk III and a turning scanner dish at its own from
// the scanner's (ships/looks.js's SHOWS_FROM), bigger at Mk V;
// nothing at Mk I, so a ship as it comes draws as it always did. ink: the
// renderer's line (lib/three/ink.js's inkHull, or inkNodes.js's: shipModels
// gives the one its world draws with), round each part on a ship the show draws.
// seat(hull): settles each part on the meshes under hull (the model, once
// it's mounted; the stand-in before), shipModelsCore's to call.
//
// A part outfit.js has drawn as another's (its `look`) is drawn as that
// one, unless it has a model of its own here (OWN_LOOKS).

import * as THREE from 'three';
import { paintMaterial, panelMaps, turned } from './hulls';
import { SKINS, chain, mountsFor } from './moduleMounts';
import { buildArms } from './moduleArms';
import { createSeat } from './moduleSeat';
import { LAY, at3, both, boxUV, frame, merge, moved, pairOf, rounded, tube } from './moduleShapes';
import { partById } from './outfit';
import { SHOWS_FROM, partScale } from './ships/looks';
import { hasCanvas } from '../../lib/canvas';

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
// the colours the boosters' exhaust burns, and the racing pipes'
const BOOSTER_COLOR = { srb: '#ffb15c', iondrive: '#7ccaff', repulsor: '#a8eeff', portal: '#7dff5c' };
const PIPE_COLOR = '#ff8a3c';
// A ship that burns something of its own burns it in whatever's strapped to
// it: Rick's cruiser runs on portal fluid, so its rockets and pipes are green.
const FUEL = { cruiser: '#7dff9a' };
// and the kind of fire each is (engines.js's FLAME_STYLES): a solid rocket boils, an ion drive is a needle (a racing pipe's a rocket's)
const BOOSTER_STYLE = { srb: 'rocket', iondrive: 'ion', repulsor: 'pulse', portal: 'plasma' };
// the part each weapon line (weapons.js's LINES) fires from, whose lights flare as it does
const LINE_SLOT = { primary: 'guns', secondary: 'secondary', ordnance: 'ordnance' };
const EASE_IN = 0.45; // seconds a part takes to swing into place
// the ink round a part on a ship the show draws: its hull's line, as wide
// (cruiser3dCore's 0.036 of the ink shipModels builds it with, LENGTH / 2.7)
const INK_WIDTH = (0.036 * 0.26) / 2.7;
const INK_COLOR = 0x1b1424;
const UVS = 9; // (the skin repeats every 1/9 of a unit: plates the size the hull's are)

export function buildModules(kind, loadout = {}, engines = [], { fresh = [], mounts = null, tiers = null, ink = null } = {}) {
  // a part with a model of its own here is drawn as it; one with none as the one it borrows the look of (outfit.js's `look`)
  const looks = (slot) => (OWN_LOOKS[slot]?.includes(loadout[slot]) ? loadout[slot] : (partById(slot, loadout[slot])?.look ?? loadout[slot]));
  const fittedLooks = Object.fromEntries(['booster', 'thrusters', 'shields'].map((k) => [k, looks(k)]));
  const at = chain(mountsFor(kind, mounts), fittedLooks); // (a garage build brings its hull's own; made room in for what else is fitted)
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
  const nozzleColors = [];
  const nozzleStyles = [];
  const nozzleRadii = []; // (each one's mouth, so its flame is as wide as what it burns out of; null: shipExhaust's guess)
  const muzzles = [];
  const launch = { secondary: [], ordnance: [] }; // (the secondary's and the ordnance's own mouths)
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
  const maps = toon || !hasCanvas() ? null : panelMaps(`part-${skinKey}`, skin);
  const mat = (m) => (made.push(m), m);
  const skinned = (color, roughness, metalness) =>
    toon
      ? new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0.02 })
      : paintMaterial(maps ? { color, map: maps.map, normalMap: maps.normalMap, normalScale: new THREE.Vector2(0.45, 0.45), roughnessMap: maps.roughnessMap, roughness, metalness } : { color, roughness, metalness });
  const worn = skin.grime > 0.3; // (the Falcon's and the RV's chrome isn't new)
  const metal = mat(skinned(maps ? '#ffffff' : skin.base, 0.62, 0.18)); // (the hull's panels: takes the paint)
  // (chrome that reads as chrome under a dock's lamps as well as in space's
  // reflections: a little of its own colour, so it isn't black where
  // there's nothing round it to mirror)
  const band = mat(skinned(skin.trim, 0.55, 0.15)); // (its markings: takes the trim)
  const dark = mat(new THREE.MeshStandardMaterial({ color: toon ? '#41454c' : '#2b2d32', roughness: toon ? 0.85 : 0.55, metalness: toon ? 0.05 : 0.55, ...(maps ? { roughnessMap: maps.roughnessMap, normalMap: maps.normalMap, normalScale: new THREE.Vector2(0.3, 0.3) } : {}) }));
  const chrome = mat(toon ? new THREE.MeshStandardMaterial({ color: '#eef1f4', roughness: 0.35, metalness: 0.4 }) : new THREE.MeshStandardMaterial({ color: worn ? '#d6d4ce' : '#eceef0', roughness: worn ? 0.3 : 0.2, metalness: 0.72 }));
  const glass = mat(new THREE.MeshStandardMaterial({ color: '#bfffd0', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.32, depthWrite: false }));
  const ceramic = mat(new THREE.MeshStandardMaterial({ color: '#3d3935', roughness: 0.86, metalness: 0.05, ...(maps ? { roughnessMap: maps.roughnessMap } : {}) }));
  const add = (geo, material, { noPaint = false } = {}) => {
    if (material === metal || material === band || material === dark) boxUV(geo, UVS);
    const mesh = new THREE.Mesh(geo, material);
    if (noPaint) mesh.userData.noPaint = true;
    made.push(geo);
    holders[slot].add(mesh);
    return mesh;
  };
  const glow = (geo, color, { idle = 0.4, hot = 3, by = 'boost', additive = true } = {}) => {
    const m = mat(new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: additive, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: !additive, side: THREE.DoubleSide }));
    glows.push({ mat: m, color: new THREE.Color(color), idle, hot, by, now: idle, slot });
    return add(geo, m);
  };
  const begin = (s) => {
    slot = s;
    holders[s] = new THREE.Group();
    holders[s].name = s;
  };
  const seatAs = (dir, embed = 0.0012) => (seats[slot] = { dir, embed, key: `${looks(slot)}` });
  const port = (list, p) => {
    list.push(p);
    (ports[slot] ??= []).push(p);
  };
  // an exhaust's mouth, the colour it burns, the kind of fire it is and how wide its mouth is
  const exhaust = (p, color, style = 'rocket', r = null) => {
    port(nozzles, p);
    nozzleColors.push(fire(color));
    nozzleStyles.push(style);
    nozzleRadii.push(r);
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
  const podSeat = () => seatAs(podSeatDir, at.podSink ?? 0.0012);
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
    exhaust(end, BOOSTER_COLOR.srb, BOOSTER_STYLE.srb, r * 0.58);
    exhaust([-end[0], end[1], end[2]], BOOSTER_COLOR.srb, BOOSTER_STYLE.srb, r * 0.58);
    podSeat();
  } else if (booster === 'iondrive') {
    // an ion engine either side where a booster goes (the belly's the
    // weapons'): an intake, the housing, a ribbed cooling section, held on as
    // a pod is, and the grid at its end glowing blue
    const L = plen * 0.92;
    const R = pr * 0.98;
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
    onPods([[housing], ...holdOn(L, R)], metal);
    onPods([[turned([[0, -L * 0.02], [R * 0.55, 0], [R * 0.62, L * 0.02]], 32), [0, 0, -L / 2 + L * 0.01]], ...[0.05, 0.11, 0.17, 0.23, 0.29].map((f) => [tube(R * 1.03, L * 0.012, 32), [0, 0, L * f], LAY])], dark);
    onPods([[tube(R * 1.01, L * 0.05, 36), [0, 0, -L * 0.24], LAY]], band);
    if (at.podSeat === 'in') onPods(straps(L, R), dark);
    podGlow(new THREE.CircleGeometry(R * 0.86, 32).translate(0, 0, L / 2 + 0.0004), fire(BOOSTER_COLOR.iondrive), { idle: 0.9, hot: 3.2 });
    onPods([-1, 0, 1].flatMap((k) => [[rounded(R * 1.7, R * 0.07, R * 0.06, R * 0.02), [0, k * R * 0.45, L / 2 + 0.0008]], [rounded(R * 0.07, R * 1.7, R * 0.06, R * 0.02), [k * R * 0.45, 0, L / 2 + 0.0008]]]), dark);
    const end = at3(podM, [0, 0, L / 2 + 0.0004]);
    exhaust(end, BOOSTER_COLOR.iondrive, BOOSTER_STYLE.iondrive, R * 0.86);
    exhaust([-end[0], end[1], end[2]], BOOSTER_COLOR.iondrive, BOOSTER_STYLE.iondrive, R * 0.86);
    podSeat();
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
    exhaust([cx, cy - pr * 0.1, cz + r * 0.95], BOOSTER_COLOR.repulsor, BOOSTER_STYLE.repulsor);
    exhaust([-cx, cy - pr * 0.1, cz + r * 0.95], BOOSTER_COLOR.repulsor, BOOSTER_STYLE.repulsor);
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
    exhaust(end, BOOSTER_COLOR.portal, BOOSTER_STYLE.portal, r * 0.5);
    exhaust([-end[0], end[1], end[2]], BOOSTER_COLOR.portal, BOOSTER_STYLE.portal, r * 0.5);
    podSeat();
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
    // a small housing on a flange at each corner, a little bell out of each open face
    const blocks = [];
    const bells = [];
    const bell = () =>
      turned(
        [
          [u * 0.15, 0],
          [u * 0.24, u * 0.32],
          [u * 0.3, u * 0.42],
        ],
        16,
      );
    for (const [x, y, z] of at.corner) {
      blocks.push([rounded(u * 1.2, u * 0.8, u * 1.2, u * 0.22), [x, y + u * 0.55, z]], [rounded(u * 1.6, u * 0.22, u * 1.6, u * 0.08), [x, y + u * 0.11, z]]);
      bells.push([bell(), [x + u * 0.6, y + u * 0.55, z], [0, Math.PI / 2, 0]], [bell(), [x, y + u * 0.95, z], [-Math.PI / 2, 0, 0]], [bell(), [x, y + u * 0.55, z + (z < 0 ? -u * 0.6 : u * 0.6)], [0, z < 0 ? Math.PI : 0, 0]]);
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
    // (the pipe's built along its curve, so it's mirrored as a geometry: both() only mirrors a placing)
    add(pairOf(merge([[pipe]])), chrome, { noPaint: true });
    add(merge(both([[flare, [x1, y1, z1], rot], [tube(R * 1.25, R * 1.2, 20), [x0, y0, z0], [Math.PI / 2, 0, 0]]])), chrome, { noPaint: true });
    const mouth = new THREE.Vector3(x1, y1, z1).addScaledVector(tangent, R * 0.5);
    glow(merge(both([[new THREE.CircleGeometry(R * 0.92, 20), mouth.toArray(), rot]])), fire(PIPE_COLOR), { idle: 0.5, hot: 3 });
    const out = mouth.toArray();
    exhaust(out, PIPE_COLOR, 'rocket', R * 0.92);
    exhaust([-out[0], out[1], out[2]], PIPE_COLOR, 'rocket', R * 0.92);
  } else if (thrusters === 'vector') {
    // a pair of vanes at each engine's mouth, steering the blast (they swing
    // with the stick about their hinges), each held out on two arms from the
    // nozzle's cowling, a pin through the hinge; out on an afterburner's
    // collar when there's one (moduleMounts.js's chain)
    const R = at.ring;
    const ends = at.engines ?? engines;
    const { lift, back } = at.vanes;
    if (ends.length) {
      const arm = R * (back + 0.45);
      add(merge(ends.flatMap(([x, y, z]) => [-1, 1].flatMap((side) => [-1, 1].map((sx) => [rounded(R * 0.16, R * 0.18, arm, R * 0.05), [x + sx * R * 0.6, y + side * R * lift, z + R * back - arm / 2 + R * 0.06]])))), metal);
      add(merge(ends.flatMap(([x, y, z]) => [-1, 1].map((side) => [tube(R * 0.08, R * 1.42, 12), [x, y + side * R * lift, z + R * back], [0, 0, Math.PI / 2]]))), dark);
    }
    for (const [x, y, z] of ends) {
      for (const side of [-1, 1]) {
        // (the vane built aft of its hinge, so it swings about it)
        const vane = add(rounded(R * 1.5, R * 0.13, R * 0.95, R * 0.05).translate(0, 0, R * 0.47), dark);
        vane.position.set(x, y + side * R * lift, z + R * back);
        vane.userData.side = side;
        vanes.push(vane);
      }
    }
  }

  // the weapons: the guns, the secondary's pods, the ordnance's launcher (moduleArms.js)
  buildArms({ u, at, looks, loadout, begin, seatAs, add, glow, port, muzzles, launch, metal, band, dark, glass });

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
      const [x, y0, z, len] = at.plate;
      const t = u * 0.5;
      // (stopping above the tanks strapped to that side, if there are any: moduleMounts.js's chain)
      const top = y0 + u * 1.6;
      const floor = Math.max(y0 - u * 1.6, at.plateFloor ?? -Infinity);
      const hgt = top - floor;
      const y = (top + floor) / 2;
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
      if (at.plateFloor != null) seats[slot].key += '|raised'; // (shorter plates settle on their own)
    }
  } else if (shields === 'fastcharge') {
    // a pair of emitter nodes on turned masts: a cup on each, the node in it
    // lit blue with a faint halo round it, a chrome ring about it
    const [x, y, z] = at.emitter;
    const mast = turned(
      [
        [0.0, 0.0],
        [u * 0.85, 0.0],
        [u * 0.85, u * 0.22],
        [u * 0.36, u * 0.44],
        [u * 0.22, u * 1.7],
        [0.0, u * 1.75],
      ],
      20,
    );
    const cup = turned(
      [
        [0.0, u * 1.6],
        [u * 0.42, u * 1.66],
        [u * 0.74, u * 2.02],
        [u * 0.7, u * 2.1],
        [u * 0.4, u * 1.84],
        [0.0, u * 1.78],
      ],
      24,
    );
    const node = y + u * 2.18;
    add(merge(both([[mast, [x, y, z], [-Math.PI / 2, 0, 0]], [cup, [x, y, z], [-Math.PI / 2, 0, 0]]])), dark);
    glow(merge(both([[new THREE.SphereGeometry(u * 0.42, 24, 16), [x, node, z]]])), '#6fd3ff', { idle: 0.95, hot: 0.95, additive: false });
    glow(merge(both([[new THREE.SphereGeometry(u * 0.7, 24, 16), [x, node, z]]])), '#3a9bff', { idle: 0.22, hot: 0.22 });
    add(merge(both([[new THREE.TorusGeometry(u * 0.86, u * 0.07, 8, 32), [x, node, z], [Math.PI / 2, 0, 0]]])), chrome, { noPaint: true });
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

  // the tiers that show: cargo pods at a station of their own (under a
  // wing's middle, under the belly, on a camper's wings), banded in the trim
  begin('cargo');
  if ((tiers?.hold ?? 1) >= SHOWS_FROM.hold && at.cargo) {
    const k = partScale(tiers.hold);
    const [x, y, z, len, r] = at.cargo;
    const [w, h, l] = [r * 1.6 * k, r * 1.3 * k, len * k];
    const on = at.cargoSeat === 'down';
    const cy = on ? y + h / 2 : y - h / 2;
    add(merge(both([[rounded(w, h, l), [x, cy, z]]])), metal);
    add(merge(both([[rounded(w * 1.05, h * 1.05, l * 0.1), [x, cy, z - l * 0.32]], [rounded(w * 1.05, h * 1.05, l * 0.1), [x, cy, z + l * 0.32]]])), band);
    seatAs(on ? 'down' : 'up');
  }
  // and a scanner dish on a short mast at a place of its own, turning as it flies
  begin('scanner');
  if ((tiers?.scanner ?? 1) >= SHOWS_FROM.scanner && at.scan) {
    const k = partScale(tiers.scanner);
    const [x, y, z] = at.scan;
    const R = 0.011 * k * (u / 0.0085);
    const mast = 0.008 * k * (u / 0.0085);
    add(merge([[tube(R * 0.12, mast), [x, y + mast / 2, z]]]), dark);
    // (a shell with a back to it, out round the lip and in under the bowl, so it's a dish from behind too; a feed on a stalk at its focus)
    const bowl = turned([[0, 0], [R * 0.5, R * 0.08], [R, R * 0.32], [R * 1.04, R * 0.36], [R * 1.06, R * 0.3], [R * 0.52, R * 0.02], [R * 0.14, -R * 0.05], [0, -R * 0.05]], 32);
    const feed = merge([[bowl], [tube(R * 0.035, R * 0.5, 8), [0, 0, R * 0.25], LAY], [new THREE.SphereGeometry(R * 0.08, 12, 8), [0, 0, R * 0.52]]]);
    const dish = add(merge([[feed, [0, 0, 0], [-0.9, 0, 0]]]), metal);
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
  if (toon && ink && hasCanvas()) {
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

  const fired = {}; // slot → how hot its lights are from a shot (1 just fired)
  const back = (t) => {
    const c = 1.7;
    return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; // (eases out, a touch past, and settles)
  };
  return {
    group,
    nozzles,
    nozzleColors,
    nozzleStyles,
    nozzleRadii,
    muzzles,
    // where a weapon line's shots leave: its own part's mouths, else the guns' barrels (none: the ship's own)
    muzzlesFor(line) {
      const own = launch[line];
      return own?.length ? own : muzzles;
    },
    flame,
    // how livery.js reads the skin: a plain panel's luminance (its base's), the markings' saturation
    fit: { mid: skin.mid ?? 0.5, marks: [0.45, 0.65], keep: 0.03 },
    boosterColor: fire(BOOSTER_COLOR[booster] ?? (thrusters === 'racing' ? PIPE_COLOR : null)),
    boosterStyle: BOOSTER_STYLE[booster] ?? 'rocket',
    seat,
    // a shot's gone (weapons.js's line, the guns' by default): the lights of the part it left from flare
    fire(line = 'primary') {
      const s = LINE_SLOT[line] ?? 'guns';
      fired[s] = (launch[line]?.length || s === 'guns') ? 1 : 0;
      if (!fired[s] && muzzles.length) fired.guns = 1; // (a line with no part of its own fires from the guns)
    },
    // whether a part's still swinging in (so the page keeps drawing)
    get easing() {
      return easing.length > 0;
    },
    update(dt, { throttle = 0, boost = false, turn = 0, climb = 0 } = {}) {
      for (const s of Object.keys(fired)) fired[s] = Math.max(0, fired[s] - dt * 4);
      const k = boost ? 1 : throttle * 0.35;
      const settle = 1 - Math.exp(-dt * 8); // (lights come up and die down, rather than snap)
      for (const g of glows) {
        const want = g.by === 'fire' ? g.idle * (1 + 2.2 * (fired[g.slot] ?? 0)) : g.idle + (g.hot - g.idle) * k;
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
