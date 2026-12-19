// The battery control room: a new compartment of the Star Destroyer tour, an
// addition beside the owner's rooms and built from the decks' kit
// (./deckKit.js). A low, dark fighting compartment in the foremost port heavy
// turret's own stack, under its gun house (./bow.js's GUNNERY_AT, from the
// hull's turret table): four gun-layers' stations at a
// long armoured viewport that looks down the real hull, a fire-control dais
// with its plot table aft of them, the capacitor bank that feeds the guns
// along the aft wall, its coolant run overhead. A design of this site's own
// in the Empire's language. Metres; the viewport is at −z (the bow).
//
//   GUNNERY: the room's size (pure)
//   GUNNERY_FIXTURES, GUNNERY_AIR, GUNNERY_CREW: its fittings, its air, its watch (pure)
//   gunnery(texture, { renderer }) → Promise<room>   as the tour's other rooms

import * as T from 'three';
import { DECK_EXPOSURE } from './rules';
import { deckLight } from './deckLight';
import { FACE, LAMP, createKit } from './deckKit';
import { beamsOf, createLamps, lampEnv } from './deckLamps';
import { createDisplays } from './deckDisplays';
import { createCrew } from './deckCrew';
import { RAIL } from './deckKit';
import { loadFittings } from './deckFittings';
import { device } from '../../lib/device';
import { createSky } from './deckSky';
import { GUNNERY_AT, createBow, outside } from './bow';
import { lampOf, readout, shipNow } from './shipState';
import { outsideNow } from './outsideState';

// The aft hatch onto the battery deck's passage: two halves meeting on the centre line, their plane
// at 6.56 (in front of the aft wall's face), slid 0.75 m each into the wall; its clear opening.
export const HATCH_AFT = Object.freeze({ plane: 6.56, travel: 0.75, half: 0.75, height: 2.6 });
export const GUNNERY = Object.freeze({ half: 5.6, fore: -4.6, aft: 6.6, height: 3.3, slit: Object.freeze({ half: 4.3, sill: 1.22, head: 2.3 }), stations: Object.freeze([-3.3, -1.1, 1.1, 3.3]), dais: Object.freeze({ z: 1.9, depth: 2.6, half: 2.3, rise: 0.3 }) });
const SCREEN = Object.freeze([0.62, 0.9, 1]);
const AMBER = Object.freeze([1, 0.55, 0.16]);

export const GUNNERY_FIXTURES = Object.freeze([
  // two short louvred banks over the stations' aisle: a fighting compartment is kept dim
  ...[-2.7, 2.7].map((x, i) => ({ id: 'bank-' + i, kind: 'bank', at: [x, 3.2, -1.5], size: [0.46, 3.4], colour: LAMP, power: 8 })),
  // each gun-layer's scope, the plot table, the capacitors' level slits, the hatch's lamp
  ...GUNNERY.stations.map((x, i) => ({ id: 'scope-' + i, kind: 'glow', at: [x, 1.0, -2.9], size: [0.5, 0.33], colour: SCREEN, power: 1.5, reach: 3.2 })),
  // a second pair of banks aft, over the capacitors' aisle
  ...[-2.7, 2.7].map((x, i) => ({ id: 'bank-aft-' + i, kind: 'bank', at: [x, 3.2, 4.3], size: [0.46, 2.4], colour: LAMP, power: 7 })),
  // a short bank over the plot, and the racks' foot strips washing each wall
  { id: 'bank-plot', kind: 'bank', at: [0, 3.2, 2.1], size: [1.3, 0.46], colour: LAMP, power: 9 },
  ...[-1, 1].flatMap((s) => [-1.75, 2.55].map((z, i) => ({ id: `racks-${s < 0 ? 'port' : 'starboard'}-${i}`, kind: 'glow', at: [s * 4.85, 0.5, z], size: [2.6, 0.03], colour: LAMP, power: 3.4, reach: 5 }))),
  { id: 'plot', kind: 'glow', at: [0, 1.5, 1.85], size: [1.5, 0.9], colour: SCREEN, power: 3.2, reach: 4.6 },
  ...[-1, 1].map((s) => ({ id: s < 0 ? 'capacitors-port' : 'capacitors-starboard', kind: 'glow', at: [s * 3.55, 1.5, 5.55], size: [3, 0.12], colour: AMBER, power: 3, reach: 4.6 })),
  { id: 'hatch', kind: 'glow', at: [0, 2.75, 6.25], size: [0.9, 0.06], colour: [1, 0.2, 0.14], power: 1.6, reach: 3.6 },
  // battle lamps, dark until the ship's alarm
  ...[[-3.9, -2.9], [3.9, -2.9], [-3.9, 3.4], [3.9, 3.4]].map(([x, z], i) => ({ id: 'battle-' + i, kind: 'battle', at: [x, 3.1, z], size: [0.12, 0.9], power: 26, reach: 9 })),
]);
export const GUNNERY_AIR = Object.freeze({
  beams: beamsOf(GUNNERY_FIXTURES, { drop: 3.2, spread: 0.9, strength: 0.5 }),
  haze: [0.011, 0.014, 0.018], sigma: 0.045, reach: 14, exposure: DECK_EXPOSURE * 1.35,
});
// The watch (./deckCrew.js): two gun-layers on their feet beside their seats,
// the fire-control officer at the plot, a trooper inside the hatch.
export const GUNNERY_CREW = Object.freeze([
  { id: 'layer-port', kind: 'officer', at: [-2.2, -2.1], yaw: 0.1 },
  { id: 'layer-starboard', kind: 'officer', at: [2.25, -2.15], yaw: -0.12 },
  { id: 'fire-control', kind: 'officer', at: [0.75, 2.75], y: GUNNERY.dais.rise, yaw: 0.2 },
  { id: 'hatch-guard', kind: 'trooper', at: [2.3, 5.35], yaw: 0.35 },
]);

export async function gunnery(texture, { renderer }) {
  const { half, fore, aft, height, slit, stations, dais } = GUNNERY;
  const scene = new T.Scene();
  scene.background = new T.Color(0x010204);
  const camera = new T.PerspectiveCamera(64, 1, 0.06, 16000); // (a fleet's line 5 km off is in sight)
  const scan = texture('bridge-metal');
  scan.wrapS = scan.wrapT = T.RepeatWrapping;
  // (contact: the foot of the walls, the roof's edge, under the viewport's lip)
  const shade = `{
    vec3 p = deckWorld;
    float ao = .4 + .6 * smoothstep(0., .4, p.y) ;
    ao *= .45 + .55 * smoothstep(0., .5, ${height.toFixed(2)} - p.y);
    ao *= .5 + .5 * smoothstep(0., .45, ${half.toFixed(2)} - abs(p.x));
    ao *= .55 + .45 * smoothstep(0., .5, min(p.z - (${fore.toFixed(2)}), ${aft.toFixed(2)} - p.z));
    outgoingLight *= ao;
  }`;
  const kit = createKit({ scan, floors: [0, dais.rise], shade });
  // the fittings' models, each in the kit's plain shape where one will not load
  const fittings = await loadFittings(device().detail);
  const { m, box, frame, tells } = kit;
  scene.environment = lampEnv(LAMP);
  scene.environmentIntensity = 0.6;
  const lamps = createLamps(scene, GUNNERY_FIXTURES, { face: FACE });
  const displays = createDisplays();
  const [helm, systems, batteries, bay] = displays.materials;
  const out = outsideNow();
  const key = new T.DirectionalLight(0xe1efff, 2.3);
  scene.add(key);

  // ── the shell: deck, roof, walls ──
  box(m.deck, 0, -0.06, (fore + aft) / 2, half * 2, 0.12, aft - fore);
  for (let x = -half + 1.2; x < half; x += 1.2) box(m.black, x, 0.003, (fore + aft) / 2, 0.018, 0.006, aft - fore);
  for (let z = fore + 1.2; z < aft; z += 1.2) box(m.black, 0, 0.003, z, half * 2, 0.006, 0.018);
  // a worn walkway of bare plate from the hatch to the stations
  box(m.trim, 0, 0.004, 1.2, 1.5, 0.008, 7.2);
  for (const s of [-1, 1]) box(m.gun, s * 0.78, 0.008, 1.2, 0.05, 0.012, 7.2);
  box(m.black, 0, height + 0.2, (fore + aft) / 2, half * 2 + 0.6, 0.4, aft - fore + 0.6);
  for (let z = fore + 0.6; z < aft; z += 1.2) {
    box(m.dark, 0, height - 0.09, z, half * 2, 0.18, 0.2);
    box(m.gun, 0, height - 0.19, z, half * 2, 0.03, 0.26);
  }
  for (const s of [-1, 1]) {
    box(m.dark, s * (half + 0.2), height / 2, (fore + aft) / 2, 0.4, height, aft - fore);
    box(m.black, s * (half - 0.03), 0.16, (fore + aft) / 2, 0.06, 0.32, aft - fore); // the kick band
    box(m.gun, s * (half - 0.02), height - 0.42, (fore + aft) / 2, 0.05, 0.1, aft - fore);
    for (let z = fore + 0.7; z < aft; z += 1.4) box(m.paint, s * (half - 0.07), height / 2, z, 0.14, height, 0.16, { shape: 'soft' });
  }
  box(m.dark, 0, height / 2, aft + 0.2, half * 2, height, 0.4);

  // ── the forward wall and its armoured viewport ──
  box(m.dark, 0, slit.sill / 2, fore - 0.25, half * 2, slit.sill, 0.5);
  box(m.dark, 0, (height + slit.head) / 2, fore - 0.25, half * 2, height - slit.head, 0.5);
  for (const s of [-1, 1]) box(m.dark, s * (half + slit.half) / 2, (slit.sill + slit.head) / 2, fore - 0.25, half - slit.half, slit.head - slit.sill, 0.5);
  // splayed armour round the opening, thick as a hull plate
  box(m.light, 0, slit.sill - 0.05, fore + 0.12, slit.half * 2 + 0.5, 0.1, 0.5, { shape: 'soft', rx: -0.32 });
  box(m.light, 0, slit.head + 0.06, fore + 0.1, slit.half * 2 + 0.5, 0.12, 0.46, { shape: 'soft', rx: 0.38 });
  for (const s of [-1, 1]) box(m.light, s * (slit.half + 0.1), (slit.sill + slit.head) / 2, fore + 0.1, 0.14, slit.head - slit.sill + 0.2, 0.46, { shape: 'soft', ry: -s * 0.4 });
  for (const x of [-2.2, 0, 2.2]) {
    box(m.trim, x, (slit.sill + slit.head) / 2, fore - 0.06, 0.09, slit.head - slit.sill, 0.2);
    for (const y of [slit.sill + 0.1, slit.head - 0.1]) box(m.black, x, y, fore + 0.05, 0.05, 0.05, 0.03, { shape: 'round', rx: Math.PI / 2 });
  }
  for (let x = -slit.half + 0.35; x < slit.half; x += 0.7) box(m.trim, x, slit.sill - 0.11, fore + 0.33, 0.03, 0.03, 0.03, { shape: 'round', rx: Math.PI / 2 });
  // a range strip and bearing marks let into the sill
  box(tells.white, 0, slit.sill - 0.19, fore + 0.34, slit.half * 2 - 0.6, 0.012, 0.02);
  for (let i = -8; i <= 8; i++) box(i % 4 ? m.gun : tells.amber, i * 0.5, slit.sill - 0.235, fore + 0.34, 0.012, i % 4 ? 0.03 : 0.06, 0.02);
  const glass = new T.Mesh(new T.PlaneGeometry(slit.half * 2, slit.head - slit.sill), new T.MeshStandardMaterial({ color: 0x0c1218, metalness: 0.9, roughness: 0.06, transparent: true, opacity: 0.14, depthWrite: false, envMapIntensity: 1.4 }));
  glass.position.set(0, (slit.sill + slit.head) / 2, fore - 0.12);
  glass.userData.outside = true; // (a pane, not the room's metal)
  scene.add(glass);
  const sky = createSky();
  // what is outside, read as the ship turns (the helm sets it each step)
  let seen = null;
  const lookOut = (now) => {
    if (now === seen) return;
    seen = now;
    sky.set(now);
    key.position.set(...now.sun).multiplyScalar(26);
    key.shadow.needsUpdate = true;
  };
  lookOut(out);
  const space = new T.Mesh(new T.PlaneGeometry(40, 16), sky.material);
  space.position.set(0, 1.8, fore - 0.6);
  space.renderOrder = -10;
  scene.add(space);

  // ── the gun-layers' stations at the viewport ──
  stations.forEach((x, i) => {
    kit.desk(x, -0.12, fore + 1.35, i % 2 ? systems : batteries, { w: 1.3 });
    if (fittings.has('seat')) fittings.put('seat', x, 0, fore + 2.3);
    else kit.seat(x, 0, fore + 2.3);
    // the laying yoke: a column with two grips and a firing key
    if (fittings.has('yoke')) fittings.put('yoke', x + 0.52, 0, fore + 1.78);
    else frame(x, 0, fore + 1.78, 0, () => {
      box(m.gun, 0.52, 0.5, 0, 0.07, 1.0, 0.07, { shape: 'round' });
      box(m.black, 0.52, 1.0, 0, 0.34, 0.05, 0.05, { shape: 'round', rz: Math.PI / 2 });
      for (const s of [-1, 1]) box(m.rubber, 0.52 + s * 0.17, 0.94, 0.02, 0.045, 0.16, 0.045, { shape: 'round', rx: 0.25 });
      box(tells.red, 0.52, 1.04, 0, 0.03, 0.02, 0.03, { shape: 'round' });
    });
    // overhead: each gun's own status strip
    box(m.black, x, height - 0.3, fore + 0.7, 1.1, 0.2, 0.28);
    for (let k = -4; k <= 4; k++) kit.indicator(x + k * 0.11, height - 0.33, fore + 0.845, 0.07, 0.03, k === i * 2 - 3 ? tells.amber : null);
  });
  // between each pair, a charge gauge: a tall slit that stands for the breech beyond the wall
  for (const x of [-2.2, 0, 2.2]) {
    box(m.gun, x, 0.62, fore + 0.32, 0.34, 1.24, 0.3, { shape: 'soft' });
    box(m.black, x, 0.72, fore + 0.48, 0.2, 0.9, 0.03);
    for (let k = 0; k < 9; k++) box(k < 6 ? tells.amber : m.dark, x, 0.34 + k * 0.095, fore + 0.5, 0.13, 0.06, 0.012);
  }

  // ── the fire-control dais and its plot ──
  box(m.deck, 0, dais.rise / 2, dais.z, dais.half * 2, dais.rise, dais.depth, { shape: 'soft' });
  box(m.trim, 0, dais.rise + 0.004, dais.z - dais.depth / 2 + 0.06, dais.half * 2 - 0.1, 0.01, 0.07);
  for (const s of [-1, 1]) {
    // a rail each side and across the front, open at the middle
    kit.pipe([s * dais.half, dais.rise, dais.z - dais.depth / 2 + 0.1], [s * dais.half, dais.rise + RAIL, dais.z - dais.depth / 2 + 0.1], 0.025, m.trim);
    kit.pipe([s * dais.half, dais.rise, dais.z + dais.depth / 2 - 0.1], [s * dais.half, dais.rise + RAIL, dais.z + dais.depth / 2 - 0.1], 0.025, m.trim);
    kit.pipe([s * dais.half, dais.rise + RAIL, dais.z - dais.depth / 2 + 0.1], [s * dais.half, dais.rise + RAIL, dais.z + dais.depth / 2 - 0.1], 0.03, m.gun);
    kit.pipe([s * dais.half, dais.rise + RAIL, dais.z - dais.depth / 2 + 0.1], [s * 0.9, dais.rise + RAIL, dais.z - dais.depth / 2 + 0.1], 0.03, m.gun);
    kit.pipe([s * 0.9, dais.rise, dais.z - dais.depth / 2 + 0.1], [s * 0.9, dais.rise + RAIL, dais.z - dais.depth / 2 + 0.1], 0.025, m.trim);
  }
  frame(0, dais.rise, dais.z - 0.2, 0, () => {
    box(m.dark, 0, 0.42, 0, 1.2, 0.84, 0.8, { shape: 'soft' });
    box(m.paint, 0, 0.9, 0, 1.9, 0.14, 1.2, { shape: 'soft' });
    frame(0, 1.0, 0.02, 0, () => {
      box(m.black, 0, 0, -0.02, 1.7, 1.02, 0.04);
      box(helm, -0.42, 0, 0.012, 0.8, 0.6, 1, { shape: 'flat' });
      box(bay, 0.42, 0, 0.012, 0.8, 0.6, 1, { shape: 'flat' });
      for (let k = -7; k <= 7; k++) kit.indicator(k * 0.11, -0.42, 0.01, 0.07, 0.035);
    }, -1.18);
    kit.panel(-0.78, 0.55, 0.42, 0.26, 0.5);
    kit.panel(0.78, 0.55, 0.42, 0.26, 0.5);
  });

  // ── the capacitor bank along the aft wall, and the hatch ──
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const x = s * (1.75 + i * 0.86);
      if (fittings.has('capacitor')) fittings.put('capacitor', x, 0, aft - 0.55, Math.PI);
      else {
        box(m.gun, x, 1.35, aft - 0.55, 0.6, 2.7, 0.6, { shape: 'round' });
        for (const y of [0.12, 1.1, 2.1, 2.62]) box(m.trim, x, y, aft - 0.55, 0.68, 0.07, 0.68, { shape: 'round' });
        box(m.black, x, 1.55, aft - 0.86, 0.12, 0.9, 0.04);
        for (let k = 0; k < 7; k++) box(k < 3 + ((i * 3 + (s > 0 ? 1 : 0)) % 4) ? tells.amber : m.dark, x, 1.2 + k * 0.115, aft - 0.875, 0.07, 0.07, 0.012);
      }
      kit.pipe([x, 2.7, aft - 0.55], [x, height - 0.32, aft - 0.55], 0.09, m.dark);
      // the coolant run, forward along the roof to the guns
      kit.pipe([x, height - 0.34, aft - 0.55], [x, height - 0.34, fore + 0.2], i % 2 ? 0.045 : 0.07, i % 2 ? m.trim : m.dark);
    }
    box(m.black, s * 3.47, 0.18, aft - 0.55, 4.1, 0.36, 0.86, { shape: 'soft' });
  }
  // (the hatch's two halves, each its own kit built into a group of its own, so they slide: ./deckDoor.js)
  const leaves = [-1, 1].map((s) => {
    const leaf = createKit({ scan, floors: [0, dais.rise], shade });
    leaf.box(leaf.m.gun, s * 0.375, 1.3, aft - 0.02, 0.75, 2.6, 0.2, { shape: 'soft' });
    leaf.box(leaf.m.paint, s * 0.34, 1.22, aft - 0.14, 0.64, 2.3, 0.06);
    leaf.box(leaf.m.black, s * 0.015, 1.22, aft - 0.15, 0.015, 2.3, 0.07);
    const group = new T.Group();
    group.name = 'gunnery-hatch-leaf';
    leaf.build(group);
    scene.add(group);
    return { group, dir: s, travel: HATCH_AFT.travel, kit: leaf };
  });
  box(tells.red, 0, 2.62, aft - 0.14, 0.9, 0.05, 0.04);
  kit.panel(1.02, 1.3, aft - 0.14, 0.24, 0.46);

  // ── the side walls: fire-control and charge racks ──
  for (const s of [-1, 1]) {
    for (const z of [-2.6, -0.9, 0.8, 4.3]) frame(s * (half - 0.16), 0, z, -s * Math.PI / 2, () => kit.rack(0, 0, 0, 1.5, 2.55));
    frame(s * (half - 0.16), 0, 2.55, -s * Math.PI / 2, () => {
      box(m.paint, 0, 1.3, -0.04, 1.3, 2.6, 0.36);
      box(m.black, 0, 1.55, 0.16, 0.9, 0.7, 0.06);
      box(s < 0 ? batteries : systems, 0, 1.55, 0.2, 0.8, 0.6, 1, { shape: 'flat' });
      kit.panel(0, 0.82, 0.16, 0.9, 0.5);
    });
  }

  // ── the lamps' own fittings ──
  for (const f of GUNNERY_FIXTURES) {
    if (f.kind === 'bank') {
      box(m.dark, f.at[0], f.at[1] + 0.07, f.at[2], f.size[0] + 0.26, 0.12, f.size[1] + 0.2);
      // (its louvres run across its long side, whichever way the bank lies)
      const long = f.size[1] >= f.size[0], n = Math.max(2, Math.round(Math.max(...f.size) / 0.43));
      for (let k = 0; k < n; k++) {
        const o = (k + 0.5) / n - 0.5;
        box(lamps.faces.white, f.at[0] + (long ? 0 : o * f.size[0]), f.at[1] - 0.005, f.at[2] + (long ? o * f.size[1] : 0), long ? f.size[0] : f.size[0] / n - 0.08, 0.03, long ? f.size[1] / n - 0.08 : f.size[1], { shape: 'soft' });
      }
    }
    if (f.kind === 'battle') {
      box(m.black, f.at[0], f.at[1] + 0.06, f.at[2], 0.26, 0.1, f.size[1] + 0.16);
      box(lamps.faces.red, f.at[0], f.at[1], f.at[2], f.size[0], 0.05, f.size[1], { shape: 'soft' });
    }
  }
  const furniture = kit.count();
  kit.build(scene);
  fittings.build(scene);

  // the ship's own hull beyond the glass, at its true size
  const bow = await createBow(renderer, GUNNERY_AT, fore - 0.15);
  bow.root.traverse((o) => { if (o.isMesh) o.renderOrder = -5; });
  scene.add(bow.root, bow.space);
  const crew = await createCrew(scene, GUNNERY_CREW, { camera });
  displays.prime(readout(shipNow()));
  const unshadow = deckLight(scene, key, 9);
  outside(bow.root);
  glass.castShadow = false;

  const spots = [
    { name: 'From the hatch', position: [0, 1.62, 5.75], target: [0, 1.2, -4.6] },
    { name: 'Gun-layer', position: [-1.1, 1.42, -2.25], target: [-1.1, 0.75, -9] },
    { name: 'Fire control', position: [0, 1.93, 2.95], target: [0, 1.1, -4] },
    { name: 'Capacitors', position: [-2.6, 1.6, 3.9], target: [4.6, 1.4, 6.2] },
  ];
  camera.position.fromArray(spots[0].position);
  camera.lookAt(...spots[0].target);
  const walkable = (x, z) => {
    if (z < fore + 2.9 && stations.some((s) => Math.abs(x - s) < 0.75)) return false; // the stations and their seats
    if (Math.abs(x) < 1.15 && z > dais.z - 0.85 && z < dais.z + 0.5) return false; // the plot table
    return !(z > aft - 1.15 && Math.abs(x) > 1.2); // the capacitors
  };
  let clock = 0;
  return {
    scene, camera, spots, walkable, bounds: [-half + 0.95, half - 0.95, fore + 1.9, aft - 0.55],
    air: { ...GUNNERY_AIR, hide: [bow.root, bow.space] },
    fixtures: GUNNERY_FIXTURES, lamps, displays, crew, bow, furniture, fittings, live: true,
    // (the hatch aft opens onto the battery deck's passage: a doorway walked, with no prompt)
    nearby: () => (camera.position.z > aft - 1.5 && Math.abs(camera.position.x) < 1.1 && Math.cos(camera.rotation.y) < -0.3 ? 'batteryway' : null),
    // the doorway it draws leaves for, by its join: slid by the tour (./deckDoor.js)
    doors: { 'gunnery-aft': { leaves, half: HATCH_AFT.half, height: HATCH_AFT.height } },
    update(dt) {
      clock += dt;
      const state = readout(shipNow());
      lamps.set(lampOf(state.ship.alarm, clock));
      displays.step(dt, state);
      crew.update(dt);
      lookOut(outsideNow());
    },
    dispose() {
      unshadow();
      leaves.forEach((l) => l.kit.dispose?.());
      crew.dispose();
      bow.dispose();
      lamps.dispose();
      displays.dispose();
      kit.dispose();
      fittings.dispose();
      sky.material.dispose();
      glass.geometry.dispose();
      glass.material.dispose();
      space.geometry.dispose();
    },
  };
}
