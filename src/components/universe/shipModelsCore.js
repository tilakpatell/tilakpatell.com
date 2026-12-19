// The ships you can fly round the universe map: Luke's X-wing and the
// Millennium Falcon, modelled in code down to their panel lines (hulls.js);
// Walt and Jesse's RV with its home-made wings, the site owner's Meshy model
// of it once it loads (until then, or without it, a camper built from simple
// shapes with a wing each side and a jet under each); and Rick's space
// cruiser, the classic saucer from the C-137 page with Rick at the wheel and
// Morty beside him (rickmorty/cruiser3d.js), once it loads; and Vader's Star
// Destroyer, the site's own hull (DESTROYER_HULL), over a plain wedge until it loads.
// Each part of one colour is merged into one mesh, so a ship is a handful of
// draws.
//
// Any of them can wear a paint job (paint.js, put on by livery.js): its
// hull and markings recoloured, its engines' glow too; and wear the core
// systems that show (the Systems tab's tiers: cargo pods, a scanner dish),
// built by modules.js.
//
// buildShip(kind, textures) → { group, setThrottle(0…1),
//   paint(paint), rim({ colour, dir, key }), outfit(tiers) → modules, modules, engines, drive(dt,
//   motion), dress(model, { clone }), mount(model, extra), update(t),
//   dispose() }
// Every ship points along −z, centred, and as long as it really is: its
// kind's size (scale.js's SHIP_SIZE, from src/data/hulls.js; `size` on the
// ship) in ship lengths (LENGTH). Each is measured as built, its bounding
// box's longer side across the deck, and scaled as a whole to that, and a
// model mounted over it takes the stand-in's measure.

//
// The ships are built here with their livery and their parts' ink line
// handed in, buildShipWith(createLivery, kind, textures, inkHull):
// ./shipModels.js builds them in livery.js's and ink.js's GLSL,
// ./shipModelsNodes.js in liveryNodes.js's and inkNodes.js's nodes, for a
// world on the node renderer.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { seg as segments } from '../../lib/detail';
import { SHIP_PROFILE } from '../../lib/three/gltf';
import { liftShade } from '../../lib/three/bakedShade';
import { settle } from '../../lib/three/shipClass';
import { sharpenMaterial } from '../../lib/three/textures';
import { FLEET_FALCON } from '../../lib/heroFile';
import { lightDestroyer } from '../../lib/three/destroyer';
import { findBank, makeBank } from '../../lib/three/bankHook';
import { rigFoils } from '../../lib/three/foilRig';
import { createFoilMotion } from '../../lib/flight/foils';
import { imperialEngines, imperialHull, imperialNozzles } from '../../lib/three/imperial';
import { tiled } from './kit';
import { buildModules } from './modules';
import { FALCON_ENGINES, XWING_ENGINES, buildFalcon, buildXwing } from './hulls';
import { LENGTH, chaseFitOf, sizeOf } from './scale';
import { shipLength } from './foot';

// (small against the planets, and much smaller than the stations: scale.js)
export { LENGTH };
export const BUILT = 0.36; // about the length the ships below are built at (each is measured: buildShipWith)
export { shipLength }; // (how long a crew's ship is, on the map and on foot: foot.js, from hulls.js)
// the line round Rick and Morty in the cruiser (rickmorty/cruiser3d.js's
// crewInk, in the saucer's units): drawn as big as the map draws them, the
// C-137 page's would be wider than their fingers and Rick's spikes of hair
export const CREW_INK = 0.012;

// Geometries placed by [position, rotation, scale], merged into one.
function parts(list) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const geos = list.map(([geo, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]]) => {
    m.compose(new THREE.Vector3(...pos), q.setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale));
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    geo.dispose();
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    return g.applyMatrix4(m);
  });
  const merged = mergeGeometries(geos);
  for (const g of geos) g.dispose();
  return merged;
}

const lambert = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.1, ...extra });
// a hull of real plates (or plain, if the textures didn't come)
const plated = (T, color, which, repeat, extra = {}) =>
  new THREE.MeshStandardMaterial({
    color,
    map: which === 'hull' ? tiled(T.hull, repeat, repeat) : null,
    normalMap: tiled(T[`${which}-normal`], repeat, repeat),
    roughnessMap: tiled(T[`${which}-rough`], repeat, repeat),
    roughness: 1,
    metalness: 0.2,
    ...extra,
  });
const glowMat = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: false, side: THREE.DoubleSide });

// along z: CylinderGeometry stands on y, so lay it down with its top forward
const tube = (rTop, rBottom, len, seg = 12) => new THREE.CylinderGeometry(rTop, rBottom, len, segments(seg)); // (lib/detail: rounder at ultra)
const LAY = [-Math.PI / 2, 0, 0];

// Until the C-137 page's cruiser arrives: a little saucer car with a glass
// dome, the same size.
function cruiser(T) {
  const group = new THREE.Group();
  const stand = new THREE.Group();
  const body = new THREE.Mesh(
    parts([
      [new THREE.SphereGeometry(0.1, segments(20), segments(12)), [0, 0, 0], [0, 0, 0], [1, 0.38, 1.6]],
      [new THREE.BoxGeometry(0.03, 0.05, 0.06), [-0.08, 0.015, 0.1], [0, 0, 0.4]],
      [new THREE.BoxGeometry(0.03, 0.05, 0.06), [0.08, 0.015, 0.1], [0, 0, -0.4]],
    ]),
    plated(T, '#b4bfc3', 'plates', 1),
  );
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.055, segments(16), segments(10), 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: '#0b1418', roughness: 0.05, metalness: 0, ior: 1.5, transparent: true, opacity: 0.25 })); // (clear glass: near black, so its reflection of the sky carries it, where a Lambert dome took nothing of it)
  dome.position.set(0, 0.025, -0.02);
  stand.add(body, dome);
  const glowM = glowMat('#9df06b');
  const glow = new THREE.Mesh(new THREE.CircleGeometry(0.03, segments(16)), glowM);
  glow.position.set(0, 0, 0.162);
  group.add(stand, glow);
  return { group, glow: [{ mat: glowM, color: new THREE.Color('#50dfff') }], stand, glowMesh: glow, nose: Math.PI }; // its model's nose (the headlights) is +z
}

// where the RV model's jets end (either side, low, a little ahead of the
// middle), measured from the model in the frame it's built in
// where the RV's jets leave, in BUILT units (the model's own: scripts/build-rv.mjs prints it)
const POD = [0.0965, -0.0261, -0.0022];

// Walt and Jesse's RV, until its model comes: a long flat-nosed motorhome
// (a dark band of windows, the brown stripe, the wheels) with a straight wing
// bolted on each side under the stripe and a jet hanging under each. Built
// to the model's own proportions (it's the wingspan that's BUILT across), so
// the jets' glow sits where the model's exhausts are too and stays put when
// the model comes.
function rv() {
  const group = new THREE.Group();
  const stand = new THREE.Group();
  const pods = [];
  const wingStripes = [];
  const wheels = [];
  const glows = [];
  for (const sx of [-1, 1]) {
    pods.push([tube(0.0099, 0.0085, 0.0535), [sx * POD[0], POD[1], -0.0303], LAY]); // the pod, its mouth forward
    pods.push([new THREE.BoxGeometry(0.003, 0.008, 0.03), [sx * POD[0], -0.018, -0.026]]); // the pylon
    wingStripes.push([new THREE.BoxGeometry(0.011, 0.0056, 0.0425), [sx * 0.0875, -0.0145, -0.019]]);
    for (const z of [-0.0909, 0.0654]) wheels.push([tube(0.0115, 0.0115, 0.012, 12), [sx * 0.0293, -0.0332, z], [0, 0, Math.PI / 2]]);
    glows.push([new THREE.CircleGeometry(0.0085, segments(14)), [sx * POD[0], POD[1], POD[2]]]);
  }
  const body = new THREE.Mesh(
    parts([
      [new THREE.BoxGeometry(0.0669, 0.0718, 0.2632), [0, 0.0022, 0]], // the box, nose to tail
      [new THREE.BoxGeometry(0.36, 0.005, 0.042), [0, -0.0145, -0.019]], // the wings, one plank right across
    ]),
    lambert('#e6dec9'),
  );
  const brown = new THREE.Mesh(parts([[new THREE.BoxGeometry(0.0675, 0.007, 0.2638), [0, -0.009, 0]], ...wingStripes]), lambert('#6e4526'));
  const dark = new THREE.Mesh(
    parts([
      [new THREE.BoxGeometry(0.0673, 0.02, 0.2), [0, 0.0148, 0.005]], // the side windows
      [new THREE.BoxGeometry(0.06, 0.03, 0.004), [0, 0.0156, -0.13]], // the windscreen
      [new THREE.BoxGeometry(0.036, 0.017, 0.004), [0, 0.0148, 0.13]], // the back window
      [new THREE.BoxGeometry(0.069, 0.006, 0.005), [0, -0.0293, -0.134]], // the bumpers
      [new THREE.BoxGeometry(0.069, 0.004, 0.004), [0, -0.0277, 0.134]],
      ...wheels,
    ]),
    lambert('#2b2d33'),
  );
  const grey = new THREE.Mesh(parts([...pods, [new THREE.BoxGeometry(0.0214, 0.0071, 0.0296), [0, 0.0415, 0.0174]]]), lambert('#8d9097', { metalness: 0.3 }));
  stand.add(body, brown, dark, grey);
  const glowM = glowMat('#ffa04a');
  group.add(stand, new THREE.Mesh(parts(glows), glowM));
  return { group, glow: [{ mat: glowM, color: new THREE.Color('#ffa04a') }], stand, nose: -Math.PI / 2 }; // its model's cab is −x
}

// The Star Destroyer's hull, the one file every part of the site that flies it
// reads (SHIP_MODELS below, and through it the map, the hangar, the chart and
// the other pilots' ships): the site's own Imperial II, the hull the fleet's
// Star Destroyers are drawn from (lib/three/imperial.js, the one place that
// names those files; public/models/imperial/README.md), its master here.
// A level's own cut of it is heroModel.js's to choose.
export const DESTROYER_HULL = imperialHull('destroyer', 'near', 'high').url;
// That model's box and its drives. The box is the file's (README.md's:
// 1,600 long, bow along −z; 970 across; from 141 under the hull's middle
// plane to the bridge tower's top 347 over it), and the drives are
// imperial.js's own, measured at the exported rims: three great bells, the
// middle one furthest aft, and four small ones in two pairs, over and under
// the plane. `fit` brings those to BUILT units about the box's middle, as a
// mounted model is centred.
const DESTROYER = (() => {
  const long = 1600;
  const mid = [0, 103.1, 0];
  const s = BUILT / long;
  const fit = ([x, y, z]) => [+(x * s).toFixed(5), +((y - mid[1]) * s).toFixed(5), +((z - mid[2]) * s).toFixed(5)];
  const byX = (a, b) => a[0] - b[0] || a[1] - b[1];
  const drives = imperialEngines('destroyer');
  const big = drives.slice(0, 3).sort(byX);
  const small = drives.slice(3).sort(byX);
  return {
    fit,
    plane: fit([0, 0, 0])[1],
    half: [485.1 * s, 0, BUILT / 2],
    tower: fit([0, 346.9, 532]),
    big: big.map(fit),
    bigR: +(big[0][3] * s).toFixed(5),
    small: small.map(fit),
    smallR: +(small[0][3] * s).toFixed(5),
  };
})();
// (three large and four small, in that order: engines.js lights them, the hangar's collars go round them)
export const DESTROYER_ENGINES = Object.freeze({ big: DESTROYER.big, bigR: DESTROYER.bigR, small: DESTROYER.small, smallR: DESTROYER.smallR });

// Vader's Star Destroyer, until its model comes: the wedge alone, a dagger of
// flat plates with the stepped deck and the bridge tower on it, built to the
// model's own box (so the drives' glow sits where the model's bells are and
// stays put when the model comes). A stand-in as the RV's and the cruiser's
// are, hidden while the model loads (shipSwap.js) and seen only without it.
function destroyer() {
  const group = new THREE.Group();
  const stand = new THREE.Group();
  const y = DESTROYER.plane;
  const [hx, , hz] = DESTROYER.half;
  const aft = DESTROYER.big[0][2] - 0.002; // (the wedge ends at its bells' station: the model's hull runs a little further aft either side of them)
  // faceted: a Star Destroyer's hull is flat plates meeting at hard edges, a ridge above and a keel below
  const corners = { nose: [0, y, -hz], port: [-hx, y, aft], starboard: [hx, y, aft], ridge: [0, y + 0.02, aft], keel: [0, y - 0.024, aft] };
  const faces = [
    ['nose', 'port', 'ridge'],
    ['nose', 'ridge', 'starboard'],
    ['nose', 'keel', 'port'],
    ['nose', 'starboard', 'keel'],
    ['port', 'keel', 'ridge'],
    ['starboard', 'ridge', 'keel'],
  ];
  const wedge = new THREE.BufferGeometry();
  const at = faces.flatMap((f) => f.flatMap((c) => corners[c]));
  wedge.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  wedge.setAttribute('uv', new THREE.Float32BufferAttribute(faces.flatMap((f) => f.flatMap((c) => [corners[c][0] / (2 * hx) + 0.5, corners[c][2] / (2 * hz) + 0.5])), 2));
  wedge.computeVertexNormals();
  const [, ty, tz] = DESTROYER.tower;
  const hull = new THREE.Mesh(
    parts([
      [wedge],
      [new THREE.BoxGeometry(0.07, 0.012, 0.1), [0, y + 0.018, tz - 0.035]], // the stepped deck
      [new THREE.BoxGeometry(0.04, 0.012, 0.06), [0, y + 0.03, tz - 0.02]],
      [new THREE.BoxGeometry(0.016, ty - y - 0.04, 0.02), [0, (ty + y + 0.03) / 2, tz]], // the tower's neck
      [new THREE.BoxGeometry(0.064, 0.008, 0.016), [0, ty - 0.008, tz]], // the bridge
    ]),
    lambert('#aeb4bc', { metalness: 0.3 }),
  );
  stand.add(hull);
  const glowM = glowMat('#bfe4ff');
  const mouths = [...DESTROYER.big.map((p) => [new THREE.CircleGeometry(DESTROYER.bigR, segments(20)), p]), ...DESTROYER.small.map((p) => [new THREE.CircleGeometry(DESTROYER.smallR, segments(14)), p])];
  const glowMesh = new THREE.Mesh(parts(mouths), glowM);
  group.add(stand, glowMesh);
  return { group, glow: [{ mat: glowM, color: new THREE.Color('#bfe4ff') }], stand, glowMesh, glowFixed: true };
}

function tieStandIn() {
  const group = new THREE.Group();
  const stand = new THREE.Group();
  const hullMat = lambert('#7d8792', { metalness: 0.35, roughness: 0.55 });
  const panelMat = lambert('#1a1f28', { metalness: 0.25, roughness: 0.5 });
  const ball = new THREE.Mesh(
    parts([
      [new THREE.SphereGeometry(0.068, segments(20), segments(14))],
      [new THREE.CylinderGeometry(0.018, 0.018, 0.26, segments(16)), [0, 0, 0], [0, 0, Math.PI / 2]],
    ]),
    hullMat,
  );
  const wings = new THREE.Mesh(
    parts([
      [new THREE.BoxGeometry(0.012, 0.24, 0.26), [-0.135, 0, 0]],
      [new THREE.BoxGeometry(0.012, 0.24, 0.26), [0.135, 0, 0]],
    ]),
    panelMat,
  );
  stand.add(ball, wings);
  const glowM = glowMat('#a6e4ff');
  const glowMesh = new THREE.Mesh(
    parts([
      [new THREE.CircleGeometry(0.014, segments(14)), [-0.022, 0, 0.07]],
      [new THREE.CircleGeometry(0.014, segments(14)), [0.022, 0, 0.07]],
    ]),
    glowM,
  );
  group.add(stand, glowMesh);
  return { group, glow: [{ mat: glowM, color: new THREE.Color('#a6e4ff') }], stand, glowMesh, nose: Math.PI };
}

// Where each ship's engines are, inside its pivot (in BUILT units, nose −z):
// the plumes leave from here (trail.js). The cruiser's are its exhaust cans,
// read off its model once it's mounted (see scene.js); these stand in.
export const ENGINES = {
  xwing: XWING_ENGINES,
  falcon: FALCON_ENGINES,
  cruiser: [
    [-0.115, 0, 0.17],
    [0.115, 0, 0.17],
  ],
  // the RV's two jets, one under each wing
  rv: [
    [-POD[0], POD[1], POD[2]],
    [POD[0], POD[1], POD[2]],
  ],
  // the Star Destroyer's three great bells, then its four small ones
  destroyer: [...DESTROYER.big, ...DESTROYER.small],
  tieadvanced: [[-0.022, 0, 0.08], [0.022, 0, 0.08]],
  tie: [[-0.024, 0, 0.07], [0.024, 0, 0.07]],
  interceptor: [[-0.022, 0, 0.08], [0.022, 0, 0.08]],
};

const BUILD = { xwing: buildXwing, falcon: buildFalcon, cruiser, rv, destroyer, tieadvanced: tieStandIn, tie: tieStandIn, interceptor: tieStandIn };

// How a paint job sits on each ship (livery.js), read off its texture: a
// plain panel's luminance, the saturation its markings stand out by (the
// X-wing's stripes, the cruiser's lights, the Falcon's old red panels), or
// the darkness (the Falcon's darker plates and machinery, the RV's brown
// stripe and trim), and below what it's glass or a vent and left alone.
// FIT is for each ship's model; HULL_FIT for the X-wing and the Falcon built
// in code (hulls.js), which stand in while their models load; `built` for
// the RV's and the cruiser's stand-ins (and the tiers that show: modules.js).
const FIT = {
  built: { mid: 0.4, marks: [0.5, 0.7], keep: 0.04 },
  // (the X-wing's stripes: on its own colour maps 56% of the fuselage's red texels and 40% of the wings' sit under
  // 0.62 saturation, so a chosen paint took them for hull; with the band at 0.5 and red's lead, 82% and 97% are
  // marks and 0.06% and 0.3% of the plain hull's texels)
  xwing: { mid: 0.36, marks: [0.5, 0.62], red: [0.18, 0.26], keep: 0.04 },
  falcon: { mid: 0.12, marks: [0.6, 0.7], dark: [0.03, 0.05, 0.35], keep: 0.015 },
  rv: { mid: 0.32, marks: [0.58, 0.7], dark: [0.06, 0.1, 0.7], keep: 0.03 },
  cruiser: { mid: 0.28, marks: [0.5, 0.7], keep: 0.05 },
  // (not yet read off its plates in a browser: the X-wing's numbers, the game's other pale hull)
  destroyer: { mid: 0.36, marks: [0.62, 0.76], keep: 0.04 },
  tieadvanced: { mid: 0.36, marks: [0.62, 0.76], keep: 0.04 },
  tie: { mid: 0.36, marks: [0.62, 0.76], keep: 0.04 },
  interceptor: { mid: 0.36, marks: [0.62, 0.76], keep: 0.04 },
};
const HULL_FIT = {
  xwing: { mid: 0.58, marks: [0.45, 0.65], keep: 0.03 },
  falcon: { mid: 0.55, marks: [0.45, 0.65], dark: [0.14, 0.22, 1], keep: 0.03 },
};
// which way each model's nose points, as a turn about y that brings it to −z
// (the game's files face +z, as every surface model does)
// (the X-wing's, the hero-ship lane's, comes nose to −z: galaxy/hero/xwing.glb)
// (the Imperial TIE fighters' GLBs face +z, so Math.PI brings their nose to −z)
const NOSE = { xwing: 0, falcon: Math.PI, destroyer: 0, tieadvanced: Math.PI, tie: Math.PI, interceptor: Math.PI };
// the materials a model's hull is made of, which take a paint job (its
// cockpit, glass, lights and engines' glow are left as they come): the
// game's names, lane V's import keeps them (the X-wing's fuselage, wings and
// gear; the Falcon's hull and its details, not its windows; the Star
// Destroyer's hull and its plating, not its windows, its bells or its greebles)
export const PAINTABLE = { xwing: /^xwing_(fuselage|wings|nose)$/, falcon: /^(Main|Details)_Shader1$/, destroyer: /^Painted alloy$/ };
// Hull parts that never take a custom paint coat yet share its space fill and rim (liveryCore.js's uHullFill):
// without it, the Star Destroyer's shadowed belly, bridge-neck and stern greebles sit 4x darker than the plating.
const SHADED = { destroyer: /^(Service galleries|Drive casings)$/ };
// a model whose other surfaces were given their values as it was cut
// (scripts/hero-ships.mjs: the X-wing's glass, steel, plastics and lamps),
// which the ship profile's satin would undo: its paint is finished here, and
// the rest only read into their classes' whole ranges (lib/three/shipClass.js),
// not the satin's; the Star Destroyer's not at all (its hull lane's)
const AS_MADE = new Set(['xwing', 'destroyer', 'tieadvanced', 'tie', 'interceptor']);
// the sky in its hull as the scene's own, not brighter (lib/three/shipLook.js's dressShip gave it 1): the Star
// Destroyer is on the one picture, its paint and steel the file's own values (AS_MADE)
const ENV = { destroyer: 1, tieadvanced: 1, tie: 1, interceptor: 1 };
// a model's own engine glow, which takes over from the stand-in's (its
// emissive maps too, as the Falcon's sublight band is): lit with the throttle
const LIGHTS = { xwing: /EngineGlow/ };
// A model's nozzles in its own file's frame, for its engines' bank (lib/three/engineBank.js): each mouth's middle,
// the way its exhaust leaves, its radius. The X-wing's four are measured on galaxy/hero/xwing.glb's own engine
// file: each can's pipe ends at z 5.98, 0.24 across its radius, and its engine layer ('xwingEngineGlow', the
// sleeve round its throat) runs down to z 5.111, 3.6 radii in
// (heroMounts.test.js holds them to the file). The mouth was first put at z 5.52, half a metre inside the pipe:
// the faces a pilot sees from the chase seat were then outside the nozzle, unlit, mirroring the sky.
// What a ship's bank is told beside its nozzles. The Falcon's file paints its grille's blue in its picture and
// leaves the material's own emissive white, so the light it throws on the hull takes the colour the grille shows
// on screen (exhaustSpec.js); and a grille is a sheet of light where a bell has a throat: brighter by `gain`.
// A fighter's cans are a few pixels across from the chase seat: at a bell's radiance its thrust did not read as it
// flew, cruise and boost alike. Its drive burns hotter for its size than a capital ship's bells: three times.
// (the Falcon's grille sits flush in its hull: the plating either side takes its light at a graze, and at the full
// LIGHT_K it bloomed, so its light is 0.12 of it: engineBank.js; with the light as the thrust, at a third the plating beside it still bloomed)
// (the X-wing's: the films' red-orange, not its file's engine layer's pink: exhaustSpec.js's too; the ships manager on the
// RTX 5090's frames, 2026-12-17)
const HERO_BANK = { falcon: { colour: '#8fd0ff', gain: 2.4, light: 0.12 }, xwing: { colour: '#ff6a3c', gain: 9 }, tieadvanced: { colour: '#8fe6ff', gain: 6 }, tie: { colour: '#8fe6ff', gain: 6 }, interceptor: { colour: '#8fe6ff', gain: 6 } };
function FALCON_GRILLE() {
  const [R, cz, y, half, sections] = [12.1, -3.8, -0.6, 0.5, 13];
  const arc = Math.asin(9 / R);
  const step = (2 * arc) / sections;
  return Array.from({ length: sections }, (_, i) => {
    const a = -arc + (i + 0.5) * step;
    const out = [Math.sin(a), 0, -Math.cos(a)];
    return { at: [R * out[0] + 0.06 * out[0], y, cz + R * out[2] + 0.06 * out[2]], aft: out, r: half * 1.08, depth: 0.12, side: [Math.cos(a), 0, Math.sin(a)], wide: (R * step) / 2 };
  });
}
export const HERO_NOZZLES = {
  xwing: [-1, 1].flatMap((sx) => [1, -1].map((sy) => ({ at: [sx * 1.495, sy * 0.7665, 5.98], aft: [0, 0, 1], r: 0.24, depth: 3.7 }))),
  destroyer: imperialNozzles('destroyer'),
  // The Falcon's sublight grille is one curved slot, not bells: thirteen sections end to end round its stern,
  // each a slot as high as the file's own 'Drive' strip (1.0, its middle 0.6 under the hull's plane) and as long
  // as its share of the arc. The strip lies on a circle 12.1 in radius about z −3.8 (its ends at x ±9, z −11.9;
  // its middle at z −15.9), in arrivals/falcon.glb's own frame, stern −z. The strip is the throat itself: a
  // mouth a hair aft of it, a throat a hair deep.
  falcon: FALCON_GRILLE(),
  // the RV's two jets, in its own file's frame (its nose is +x): each pod under a wing ends in an open ring at
  // x -0.301, 0.047 in radius, about y -0.136 and z 0.51 either side, the pod's works a radius and a third inside
  // (heroMounts.test.js holds them to the three cuts of the file)
  rv: [-1, 1].map((sz) => ({ at: [-0.301, -0.136, sz * 0.51], aft: [-1, 0, 0], r: 0.047 })),
  tieadvanced: imperialNozzles('tieadvanced'),
  tie: imperialNozzles('tie'),
  interceptor: imperialNozzles('interceptor'),
};
// a flown ship's nozzles, in its own file's frame ({ at, aft, r, depth?, side?, wide? }), or null: for the combat
// lane, which nozzle a hit astern reaches (each one's index is the bank's, engineBank.js's dim)
export const nozzlesOf = (kind) => HERO_NOZZLES[kind] ?? null;
// The part a model's file lays across each mouth (the X-wing's 'xwingEngineGlowTrans'): the owner's own, so it
// stays as its file made it, drawn at its authored strength. What went is the throttle driving it to 3.3 times
// white (the starburst over each engine): the nozzle's light is the bank's.
const MOUTH_CARD = { xwing: /^xwingEngineGlowTrans$/ };
// A ship whose wings open (the X-wing's S-foils: lib/flight/foils.js): today's file split by its wings onto pivots
// of their own when it is mounted (lib/three/foilRig.js), each nozzle on its wing's pivot, so the bank's glow and
// light ride with it. The ship's `foils` is the one number, `open`, its wings' motion (want, hold, step).
const FOILED = new Set(['xwing']);
const MOUTH_GLOW = 1.8; // (its emissive at full thrust: over the film's white, so it blooms a little; under the starburst's 3.3)
// where a model sits once it's centred (BUILT units): the Falcon's saucer
// on the stand-in's, so the parts and the exhaust are where they should be
const SHIFT = { falcon: [0, 0, -0.047] };
// how its paint takes the light: these come glossier than painted metal
// should, from their own maps, so those go, for the paint of the ship
// profile (lib/three/gltf: a satin at its roughest, no metal in it; the
// Falcon's was clay at roughness 1)
const PAINT = { metalness: SHIP_PROFILE.metalness.paint, roughness: SHIP_PROFILE.roughness[1] };
// (the X-wing's hull carries its own metal-rough map, read from its own colour: scripts/xwing-maps.mjs, its clean
// paint at that same 0.6. It keeps it, and takes the flat paint only where it has none. The Falcon takes the satin
// over its maps, as it always has: the light bench holds its look, scripts/light/bench.mjs.)
export const FINISH = { xwing: PAINT, falcon: PAINT };
const OWN_MAPS = new Set(['xwing']);
// The Star Destroyer you fly carries no light of its own on its hull (#2701, the Photoreal rule): no fill, no
// exhaust from lib/three/imperial.js's lightImperial, which is not called on it. Its paint and steel are the file's
// (AS_MADE), its sky the scene's (ENV), its bells their authored strength (`bells` below, #2699), and its lamps
// lib/three/destroyer.js's lightDestroyer.
// a model's hull in its finish (before its shaders are made: a map gone is a different shader)
const finish = (kind, model) =>
  FINISH[kind] &&
  model.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (PAINTABLE[kind]?.test(m.name) && !m.userData.finished && !(OWN_MAPS.has(kind) && (m.roughnessMap || m.metalnessMap))) Object.assign(m, FINISH[kind], { needsUpdate: true }).userData.finished = true;
    // (the Falcon's decks carry their baked occlusion in their vertex colours, which glTF multiplies into the paint:
    // half the star's light gone from the sunlit side. Lifted for a star's light, lib/three/bakedShade.js; the file's
    // own colours, and every other place that draws the hull, are as they were)
    // (its side wall, `Rim`, has its paint in those colours too, so it takes the decks' lift as a plain gain: by area
    // their shade goes 0.58 → 0.85)
    const lift = SUNLIT_SHADE[kind];
    if (lift && [o.material].flat().some((m) => PAINTABLE[kind]?.test(m.name))) o.geometry = liftShade(o.geometry);
    else if (lift?.gain && [o.material].flat().some((m) => lift.gain.test(m.name))) o.geometry = liftShade(o.geometry, { scale: lift.by });
  });
const SUNLIT_SHADE = { falcon: { gain: /^Rim$/, by: 0.85 / 0.58 } };

// the models that take over from the built ships, when they load (the
// cruiser is built by the C-137 page's own code instead; see scene.js): the
// X-wing charles.woods's High Poly X-Wing Fighter at 620,145 triangles with
// its cockpit (galaxy/hero/, scripts/hero-ships.mjs, the hero-ship lane,
// over the game's), the Falcon the fleet's, the RV built here
// (scripts/build-rv.mjs), and their stand-ins are built whole (hulls.js)
export const SHIP_MODELS = { xwing: '/models/galaxy/hero/xwing.glb', falcon: FLEET_FALCON, rv: '/models/universe/rv-wings.glb', destroyer: DESTROYER_HULL }; // (the fleet’s gear-up Falcon, also the fallback for the one you fly)

export function buildShipWith(createLivery, kind, T = {}, inkHull = null) {
  const ship = (BUILD[kind] ?? cruiser)(T);
  const engines = ENGINES[kind] ?? [];
  const size = sizeOf(kind); // (how many ship lengths long it is: scale.js)
  const pivot = new THREE.Group(); // banks and bobs inside the group the scene moves
  // (as long as it is: measured as built, its longer side across the deck, and scaled to its size's length)
  const dims = new THREE.Box3().setFromObject(ship.group).getSize(new THREE.Vector3());
  const built = Math.max(dims.x, dims.z) || BUILT;
  pivot.scale.setScalar((LENGTH * size) / built);

  pivot.add(ship.group);
  const group = new THREE.Group();
  group.add(pivot);
  let mounted = null;
  let ownGlow = false;
  const livery = createLivery();
  livery.apply(ship.group, HULL_FIT[kind] ?? FIT.built);
  for (const g of ship.glow) g.own = g.color.clone();
  let throttle = 0;
  let coat = null; // the paint it wears
  let modules = null; // the core systems that show
  let hull = null; // the model mounted over the stand-in, which they sit on
  let fittedTiers = null; // (the tiers that show, as last fitted)
  let lights = []; // the model's own engine glow, once it's mounted
  // The Imperial hull's two emissive maps are the actual bell cores and
  // liners. Their exported strengths are independent of the nozzle plume.
  const bells = new Map();
  let parked = false;
  const foils = FOILED.has(kind) ? createFoilMotion() : null;
  if (foils) group.userData.foils = foils; // (what lib/flight/foils.js's openOf reads)
  let rig = null;
  let lastT = null;
  let preppedModel = null;
  let banked = null;
  const prepHeroModel = (model) => {
    if (preppedModel === model) return banked;
    if (preppedModel && preppedModel !== model) {
      bells.clear();
      lights.length = 0;
      rig = null;
      banked = null;
    }
    preppedModel = model;
    // The Star Destroyer’s and the X-wing’s engines are a bank on the model itself (lib/three/engineBank.js): the
    // glow on its nozzles’ own faces, a light a nozzle, its thrust from engines.js. Made before the materials are read below, so the
    // file’s engine layer (‘Engine core’, ‘Engine liner’) is the bank’s and not a flat emissive (`bells`).
    if (foils && !rig && !findBank(model)) {
      rig = rigFoils(model, { inner: (m) => m?.name === 'xwing_wings' }); // (shut, as the file stands, so the bank finds each nozzle’s faces where its row says)
      model.updateMatrixWorld(true);
    }
    const rows = rig ? HERO_NOZZLES[kind].map((n) => ({ ...n, node: rig.nodeAt(n.at) })) : HERO_NOZZLES[kind];
    banked = HERO_NOZZLES[kind] ? (findBank(model) ?? makeBank(model, { kind, nozzles: rows, ...HERO_BANK[kind] })) : null;
    model.traverse((o) => {
      if (!o.isMesh) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        // The viewer’s authored materials have their own metal, roughness
        // and emission. A paint map used as a fill here used to become a
        // white engine light on the whole deck as the throttle rose.
        // Only the Star Destroyer’s bell cores and liners glow, at their own strength; no other of its
        // materials is taken for an engine light.
        if (kind === 'destroyer' && m.emissiveMap && /^Engine (core|liner)$/.test(m.name)) bells.set(m, m.emissiveIntensity);
        // Each read as what it is (lib/three/shipClass.js): paint, bare metal, glass or a light, never a half
        // metal, glass never rough, black paint never a hole, the sky in it the scene’s own, 1 (not the ship
        // profile’s half metal 0.65 or its sky at 1.3). Not a paint this file has finished above, nor the Star
        // Destroyer’s, the captain’s own file’s paint and steel (AS_MADE): those keep their own and the sky at 1.
        if (!m.userData.finished && kind !== 'destroyer') settle(m, { paint: AS_MADE.has(kind) ? undefined : SHIP_PROFILE.roughness });
        else if ('envMapIntensity' in m) m.envMapIntensity = ENV[kind] ?? 1;
        sharpenMaterial(m);
        // The part a file lays across a mouth glows with the bank, in its own colour: dull with the engines out,
        // bright at full thrust, never the 3.3 times white the throttle drove it to. And it is a light, not a
        // mirror: on the map it reflected the sky, a blue pane over each engine that hid the glow behind it
        // and looked the same at cruise and at boost.
        if (banked && MOUTH_CARD[kind]?.test(m.name) && !m.userData.follows) {
          m.userData.follows = true;
          if ('envMapIntensity' in m) m.envMapIntensity = 0;
          Object.assign(m, { metalness: 0, roughness: 1 });
          banked.follow(m, 0.15, MOUTH_GLOW);
        }
        // (a model’s engine layer that a bank has taken is the bank’s to light, not this glow’s)
        if (kind !== 'destroyer' && m.emissive && !m.userData.engineLayer && !(banked && MOUTH_CARD[kind]?.test(m.name)) && (m.emissiveMap || LIGHTS[kind]?.test(m.name)) && !lights.includes(m)) lights.push(m);
      }
    });
    // (the livery copies the materials it paints: the engines’ light taught to the copies)
    banked?.teach();
    if (rig) {
      rig.pose(foils.open);
      model.updateMatrixWorld(true);
    }
    return banked;
  };
  const glow = () => {
    const k = parked ? 0.15 : 0.5 + 2.8 * throttle; // (past 1 at speed, so it blooms)
    for (const g of ship.glow) g.mat.color.copy(g.color).multiplyScalar(k);
    for (const [m, strength] of bells) m.emissiveIntensity = parked ? 0 : strength;
    for (const m of lights) {
      m.emissive.set(coat?.glow ?? (m.emissiveMap ? '#ffffff' : ship.glow[0]?.own ?? '#ffffff'));
      // The grille has its own HDR lamp. Keep its full blue at idle and
      // let the plume pick up the throttle without bleaching the slot.
      if (kind === 'falcon' && m.name === 'Drive') m.emissiveIntensity = parked ? 0 : 6 + 2 * throttle;
      else m.emissiveIntensity = m.emissiveMap ? k * 0.9 : k;
    }
  };
  return {
    length: LENGTH * size, // (map units, nose to tail: its true length, hulls.js through SHIP_SIZE)
    update(t) {
      if (foils) {
        let dt = 0;
        if (!Number.isFinite(t)) dt = foils.moving ? 1 / 60 : 0;
        else {
          dt = lastT === null ? 0 : t === lastT ? (foils.moving ? 1 / 60 : 0) : Math.min(0.25, Math.max(0, t - lastT));
          lastT = t;
        }
        foils.step(dt);
        rig?.pose(foils.open);
      }
      mounted?.update?.(t);
      ship.update?.(t);
    },
    dispose() {
      preppedModel = null;
      banked = null;
      mounted?.dispose?.();
      ship.dispose?.();
      modules?.dispose();
      livery.dispose();
    },
    size, // (its length in ship lengths: what frames it or stands it somewhere reads this, not its kind)
    chase: chaseFitOf(kind), // (how the chase camera frames it beside its size's: scale.js's { reach, rise })
    // the wardrobe's looks on a crew its model seats (the cruiser's Rick and Morty)
    setLooks(looks) {
      mounted?.setLooks?.(looks);
    },
    engines, // (where its exhaust leaves, in BUILT units)
    foils, // (its wings, where they open: { open, want(to, { quick, delay }), hold(open) }; null for a ship without)
    group,
    pivot,
    setThrottle(k) {
      throttle = k;
      glow();
    },
    // the core systems that show (the ship's tiers): the old ones off, these
    // on, in the ship's paint
    outfit(tiers = null) {
      // (the tiers that show just bought swing into place; a ship's first fit is just there)
      const fresh = [];
      if (fittedTiers && (tiers?.hold ?? 1) !== (fittedTiers.hold ?? 1)) fresh.push('cargo');
      if (fittedTiers && (tiers?.scanner ?? 1) !== (fittedTiers.scanner ?? 1)) fresh.push('scanner');
      fittedTiers = { ...(tiers ?? {}) };
      if (modules) {
        modules.group.removeFromParent();
        modules.dispose();
      }
      modules = buildModules(kind, { fresh, tiers, ink: inkHull });
      livery.apply(modules.group, modules.fit ?? FIT.built); // (the parts' skin, read as its own)
      ship.group.add(modules.group);
      modules.seat?.(hull ?? ship.stand ?? null); // (flush on the hull it has: the model's once it's mounted)
      return modules;
    },
    get modules() {
      return modules;
    },
    // as it flies: { throttle, boost, turn, climb } (the model's own moving parts; the scanner's dish turning)
    drive(dt, motion) {
      mounted?.drive?.(motion);
      modules?.update(dt);
    },
    // the light on its edges from the stars that aren't its key (livery.js), each frame
    rim(light) {
      livery.rim(light);
    },
    // a paint job (paint.js), or the factory's
    paint(p) {
      coat = p?.hull ? p : null;
      livery.set(coat);
      for (const g of ship.glow) g.color.set(coat?.glow ?? g.own);
      mounted?.tint?.(coat?.glow ?? null);
      glow();
    },
    // the ship’s model, taught the paint, rigged and banked before its shaders
    // are made so mounting it doesn’t stall; `clone` when its materials are shared
    dress(model, { clone = false } = {}) {
      if (!model) return model;
      livery.apply(model, FIT[kind] ?? FIT.built, { clone, only: PAINTABLE[kind], shade: SHADED[kind] });
      finish(kind, model);
      prepHeroModel(model);
      return model;
    },
    // parked on a planet (true): the engines' glow goes out
    park(on) {
      parked = on;
      if (ship.glowMesh) ship.glowMesh.visible = !on && !ownGlow;
      glow();
    },
    // the ship's model, when it comes: sized to the stand-in, which goes.
    // `extra` is what a built model brings: update(t) each frame, dispose(),
    // whether it has its own engine glow and tint(color) for it
    mount(model, extra = {}) {
      if (!ship.stand || !model) return false;
      mounted = extra;
      livery.apply(model, FIT[kind] ?? FIT.built, { only: PAINTABLE[kind], shade: SHADED[kind] }); // (if it wasn't dressed already)
      finish(kind, model);
      const bank = prepHeroModel(model);
      if (coat) extra.tint?.(coat.glow);
      if (rig && foils.open !== 0) {
        rig.pose(0);
        model.updateMatrixWorld(true);
      }
      const box = new THREE.Box3().setFromObject(model);
      const dims = box.getSize(new THREE.Vector3());
      model.position.sub(box.getCenter(new THREE.Vector3()));
      if (rig) {
        rig.pose(foils.open);
        model.updateMatrixWorld(true);
      }
      const holder = new THREE.Group();
      holder.add(model);
      holder.scale.setScalar(built / Math.max(dims.x, dims.z, 1e-6)); // (the stand-in's measure, so it flies at the table's length too)
      holder.rotation.y = NOSE[kind] ?? ship.nose ?? 0; // turned so its nose points along −z
      if (kind === 'destroyer' && model.userData.destroyer) {
        group.userData.destroyer = true;
        lightDestroyer(model, holder.scale.x * pivot.scale.x);
      }
      if (SHIFT[kind]) holder.position.set(...SHIFT[kind]);
      if (lights.length || bells.size) extra = { ...extra, ownGlow: true };
      ship.stand.visible = false;
      ship.group.add(holder);
      // A model whose engines are a bank glows on its own bells. The stand-in’s flat discs across its mouths go
      // with the stand-in: left drawn, they covered every bell with a white disc at 3.3 times the film’s white.
      if (bank) {
        extra = { ...extra, ownGlow: true };
        const inside = new Set();
        holder.traverse((o) => inside.add(o.id));
        const glowMats = new Set(ship.glow.map((g) => g.mat));
        ship.group.traverse((o) => {
          if (o.isMesh && !inside.has(o.id) && glowMats.has(o.material)) o.visible = false;
        });
      }
      hull = holder;
      modules?.seat?.(holder); // (the parts, built on the stand-in, settled on the model)
      ownGlow = Boolean(extra.ownGlow);
      if (extra.ownGlow && ship.glowMesh) ship.glowMesh.visible = false;
      // the engines' glow at its tail, where the ship has one of its own
      // (its length runs along x if it was turned a quarter)
      if (ship.glowMesh && !ship.glowFixed) {
        const along = Math.abs(Math.sin(holder.rotation.y)) > 0.5 ? dims.x : dims.z;
        ship.glowMesh.position.z = (along / Math.max(dims.x, dims.z)) * (built / 2) + 0.004;
        if (ship.glowOnModel) ship.glowMesh.scale.set(...ship.glowOnModel, 1);
      }
      glow();
      return true;
    },
  };
}
