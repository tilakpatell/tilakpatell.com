// Flight control: a new compartment of the Star Destroyer tour, an addition
// beside the owner's rooms and built from the decks' kit (./deckKit.js). A
// long booth high behind the hangar's aft wall, its whole forward side glass,
// looking down the flight line to the launch aperture. What it looks at is
// the owner's hangar itself: his room is built by his own `hangar()`, exactly
// as he made it, and stands beyond the glass with its fighters, its lamps and
// its crew. Nothing of his is changed: in this room's copy alone his aft wall
// is not drawn (a clip at the glass), since the booth looks through where it
// stands. Six controllers' desks along the glass, the flight director's dais
// and traffic plot behind them, status racks, the hatch aft.
//
//   CONTROL: the booth's place and size in the hangar's metres (pure)
//   CONTROL_FIXTURES, CONTROL_CREW: its fittings and its watch (pure)
//   control(texture, opts) → Promise<room>   as the tour's other rooms

import * as T from 'three';
import { hangar } from './hangar';
import { FACE, LAMP, createKit } from './deckKit';
import { beamsOf, createLamps } from './deckLamps';
import { createDisplays } from './deckDisplays';
import { createCrew } from './deckCrew';
import { RAIL } from './deckKit';
import { loadFittings } from './deckFittings';
import { device } from '../../lib/device';
import { lampOf, readout, shipNow } from './shipState';

// The floor's height over the flight deck, the glass's z (just inside the
// hangar's aft wall, which stands at 30.8), and the booth behind it.
export const CONTROL = Object.freeze({ floor: 9.4, glass: 30.7, depth: 6.7, half: 7.5, height: 3.2, sill: 0.95, head: 2.75, desks: Object.freeze([-5.25, -3.15, -1.05, 1.05, 3.15, 5.25]), dais: Object.freeze({ z: 4.3, depth: 2.4, half: 2.2, rise: 0.3 }) });
const SCREEN = Object.freeze([0.62, 0.9, 1]);
const Y = CONTROL.floor, Z = CONTROL.glass;

export const CONTROL_FIXTURES = Object.freeze([
  ...[-3.4, 3.4].map((x, i) => ({ id: 'bank-' + i, kind: 'bank', at: [x, Y + 3.1, Z + 3.6], size: [0.46, 3.6], colour: LAMP, power: 2.4 })),
  ...CONTROL.desks.map((x, i) => ({ id: 'desk-' + i, kind: 'glow', at: [x, Y + 1.0, Z + 1.25], size: [0.5, 0.33], colour: SCREEN, power: 1.3, reach: 3 })),
  { id: 'plot', kind: 'glow', at: [0, Y + 1.5, Z + CONTROL.dais.z - 0.1], size: [1.5, 0.9], colour: SCREEN, power: 3, reach: 4.6 },
  ...[-1, 1].map((s) => ({ id: s < 0 ? 'board-port' : 'board-starboard', kind: 'glow', at: [s * 4.6, Y + 1.7, Z + CONTROL.depth - 0.5], size: [1.6, 1.1], colour: SCREEN, power: 2.2, reach: 4 })),
  { id: 'hatch', kind: 'glow', at: [0, Y + 2.75, Z + CONTROL.depth - 0.35], size: [0.9, 0.06], colour: [1, 0.2, 0.14], power: 1.6, reach: 3.6 },
  ...[[-5.6, 1.6], [5.6, 1.6], [-5.6, 5.2], [5.6, 5.2]].map(([x, z], i) => ({ id: 'battle-' + i, kind: 'battle', at: [x, Y + 3.0, Z + z], size: [0.12, 0.9], power: 24, reach: 9 })),
]);
// The watch (./deckCrew.js): three controllers on their feet at the glass,
// the flight director at the plot, a trooper inside the hatch.
export const CONTROL_CREW = Object.freeze([
  { id: 'controller-port', kind: 'officer', at: [-4.2, Z + 2.2], y: Y, yaw: 0.1 },
  { id: 'controller-mid', kind: 'officer', at: [0.05, Z + 2.25], y: Y, yaw: -0.08 },
  { id: 'controller-starboard', kind: 'officer', at: [4.25, Z + 2.15], y: Y, yaw: -0.15 },
  { id: 'flight-director', kind: 'officer', at: [0.6, Z + CONTROL.dais.z + 0.75], y: Y + CONTROL.dais.rise, yaw: 0.15 },
  { id: 'hatch-guard', kind: 'trooper', at: [-1.9, Z + CONTROL.depth - 0.8], y: Y, yaw: -0.3 },
]);

export async function control(texture, opts) {
  const { half, depth, height, sill, head, desks, dais } = CONTROL;
  // the owner's hangar, as its own module builds it
  const bay = await hangar(texture, opts);
  const { scene, camera } = bay;
  const { renderer } = opts;
  scene.userData.borrows = 'hangar';
  const clip = [new T.Plane(new T.Vector3(0, 0, -1), Z - 0.05)];
  const clipped = renderer.localClippingEnabled;
  renderer.localClippingEnabled = true;
  scene.traverse((o) => {
    if (!o.isMesh && !o.isSprite) return;
    o.userData.borrowed = true; // (his, not this room's: the checks count the booth alone)
    if (o.parent?.name === 'deck-crew' || o.userData.crew) return;
    for (const mat of Array.isArray(o.material) ? o.material : [o.material]) if (mat && !mat.isShaderMaterial) mat.clippingPlanes = clip;
  });

  const scan = texture('bridge-metal');
  scan.wrapS = scan.wrapT = T.RepeatWrapping;
  const shade = `{
    vec3 p = deckWorld - vec3(0., ${Y.toFixed(2)}, ${Z.toFixed(2)});
    float ao = .4 + .6 * smoothstep(0., .4, p.y);
    ao *= .45 + .55 * smoothstep(0., .5, ${height.toFixed(2)} - p.y);
    ao *= .5 + .5 * smoothstep(0., .45, ${half.toFixed(2)} - abs(p.x));
    ao *= .6 + .4 * smoothstep(0., .5, ${depth.toFixed(2)} - p.z);
    outgoingLight *= ao;
  }`;
  const kit = createKit({ scan, floors: [Y, Y + dais.rise], shade });
  // the fittings' models, each in the kit's plain shape where one will not load
  const fittings = await loadFittings(device().detail);
  const { m, box, frame, tells } = kit;
  const lamps = createLamps(scene, CONTROL_FIXTURES, { face: FACE });
  const displays = createDisplays();
  const [helm, systems, batteries, bayBoard] = displays.materials;

  // everything below is in the booth's own frame: its deck at 0, the glass at z 0, aft at +z
  frame(0, Y, Z, 0, () => {
    // ── the shell ──
    box(m.deck, 0, -0.08, depth / 2, half * 2, 0.16, depth);
    for (let x = -half + 1.5; x < half; x += 1.5) box(m.black, x, 0.003, depth / 2, 0.018, 0.006, depth);
    for (let z = 1.3; z < depth; z += 1.3) box(m.black, 0, 0.003, z, half * 2, 0.006, 0.018);
    box(m.trim, 0, 0.004, depth / 2 + 0.5, 1.5, 0.008, depth - 2.4);
    box(m.black, 0, height + 0.2, depth / 2, half * 2 + 0.6, 0.4, depth + 0.4);
    for (let z = 0.6; z < depth; z += 1.2) {
      box(m.dark, 0, height - 0.09, z, half * 2, 0.18, 0.2);
      box(m.gun, 0, height - 0.19, z, half * 2, 0.03, 0.26);
    }
    box(m.dark, 0, -0.6, depth / 2, half * 2 + 0.8, 0.9, depth + 0.4); // the booth's underside, seen from the deck
    for (const s of [-1, 1]) {
      box(m.dark, s * (half + 0.2), height / 2, depth / 2, 0.4, height, depth);
      box(m.black, s * (half - 0.03), 0.16, depth / 2, 0.06, 0.32, depth);
      for (let z = 0.7; z < depth; z += 1.4) box(m.paint, s * (half - 0.07), height / 2, z, 0.14, height, 0.16, { shape: 'soft' });
      for (const z of [2.6, 4.6]) frame(s * (half - 0.16), 0, z, -s * Math.PI / 2, () => kit.rack(0, 0, 0, 1.5, 2.6));
    }
    box(m.dark, 0, height / 2, depth + 0.2, half * 2, height, 0.4);

    // ── the glass wall: a low sill, a deep head, mullions, one long pane ──
    box(m.dark, 0, sill / 2, -0.12, half * 2, sill, 0.34);
    box(m.light, 0, sill + 0.03, 0.02, half * 2, 0.08, 0.5, { shape: 'soft', rx: -0.2 });
    box(m.dark, 0, (height + head) / 2, -0.12, half * 2, height - head, 0.34);
    box(m.light, 0, head - 0.02, 0.02, half * 2, 0.1, 0.42, { shape: 'soft', rx: 0.3 });
    for (let x = -half; x <= half + 0.01; x += 2.1 * 5 / 7) {
      box(m.trim, x, (sill + head) / 2, -0.06, 0.1, head - sill, 0.22, { shape: 'soft' });
      box(m.black, x, sill + 0.12, 0.06, 0.05, 0.05, 0.03, { shape: 'round', rx: Math.PI / 2 });
    }
    // overhead, a row of repeaters tilted down to the desks
    for (const [i, x] of [-4.2, -1.4, 1.4, 4.2].entries()) {
      frame(x, height - 0.38, 0.5, 0, () => {
        box(m.gun, 0, 0, 0, 1.3, 0.5, 0.14, { shape: 'soft' });
        box(m.black, 0, 0, 0.05, 1.18, 0.42, 0.06);
        box([bayBoard, systems, batteries, helm][i], 0, 0, 0.085, 0.56, 0.38, 1, { shape: 'flat' });
        kit.panel(0.42, 0, 0.03, 0.3, 0.36);
        kit.panel(-0.42, 0, 0.03, 0.3, 0.36);
      }, 0.5);
    }

    // ── the controllers' desks along the glass ──
    desks.forEach((x, i) => {
      kit.desk(x, -0.14, 1.25, [bayBoard, helm, systems, batteries][i % 4], { w: 1.5 });
      if (fittings.has('seat')) fittings.put('seat', x, Y, Z + 2.2);
      else kit.seat(x, 0, 2.2);
      // a handset and a strip of launch keys at each elbow
      if (fittings.has('handset')) fittings.put('handset', x + 0.6, Y + 0.72, Z + 1.52, Math.PI / 2);
      else box(m.black, x + 0.62, 0.74, 1.5, 0.08, 0.05, 0.22, { shape: 'soft' });
      for (let k = 0; k < 4; k++) box(k === i % 4 ? tells.amber : m.gun, x - 0.6, 0.75, 1.36 + k * 0.07, 0.07, 0.02, 0.05);
    });

    // ── the flight director's dais and traffic plot ──
    box(m.deck, 0, dais.rise / 2, dais.z, dais.half * 2, dais.rise, dais.depth, { shape: 'soft' });
    box(m.trim, 0, dais.rise + 0.004, dais.z - dais.depth / 2 + 0.06, dais.half * 2 - 0.1, 0.01, 0.07);
    for (const s of [-1, 1]) {
      const fz = dais.z - dais.depth / 2 + 0.1, bz = dais.z + dais.depth / 2 - 0.1, top = dais.rise + RAIL;
      kit.pipe([s * dais.half, dais.rise, fz], [s * dais.half, top, fz], 0.025, m.trim);
      kit.pipe([s * dais.half, dais.rise, bz], [s * dais.half, top, bz], 0.025, m.trim);
      kit.pipe([s * dais.half, top, fz], [s * dais.half, top, bz], 0.03, m.gun);
      kit.pipe([s * dais.half, top, fz], [s * 0.95, top, fz], 0.03, m.gun);
      kit.pipe([s * 0.95, dais.rise, fz], [s * 0.95, top, fz], 0.025, m.trim);
    }
    frame(0, dais.rise, dais.z - 0.25, 0, () => {
      box(m.dark, 0, 0.42, 0, 1.2, 0.84, 0.8, { shape: 'soft' });
      box(m.paint, 0, 0.9, 0, 1.9, 0.14, 1.2, { shape: 'soft' });
      frame(0, 1.0, 0.02, 0, () => {
        box(m.black, 0, 0, -0.02, 1.7, 1.02, 0.04);
        box(bayBoard, -0.42, 0, 0.012, 0.8, 0.6, 1, { shape: 'flat' });
        box(helm, 0.42, 0, 0.012, 0.8, 0.6, 1, { shape: 'flat' });
        for (let k = -7; k <= 7; k++) kit.indicator(k * 0.11, -0.42, 0.01, 0.07, 0.035);
      }, -1.18);
      kit.panel(-0.78, 0.55, 0.42, 0.26, 0.5);
      kit.panel(0.78, 0.55, 0.42, 0.26, 0.5);
    });

    // ── the aft wall: the hatch between two status boards ──
    box(m.gun, 0, 1.3, depth - 0.02, 1.5, 2.6, 0.2, { shape: 'soft' });
    for (const s of [-1, 1]) {
      box(m.paint, s * 0.34, 1.22, depth - 0.14, 0.64, 2.3, 0.06);
      frame(s * 4.6, 0, depth - 0.02, Math.PI, () => {
        box(m.paint, 0, 1.5, -0.06, 4.2, 2.7, 0.3);
        box(m.black, 0, 1.7, 0.11, 1.9, 1.3, 0.06);
        box(s < 0 ? systems : batteries, 0, 1.7, 0.15, 1.6, 1.1, 1, { shape: 'flat' });
        kit.panel(-1.5, 1.7, 0.11, 0.7, 1.2);
        kit.panel(1.5, 1.7, 0.11, 0.7, 1.2);
        kit.panel(0, 0.62, 0.11, 3.6, 0.5);
        box(tells.white, 0, 0.2, 0.12, 3.4, 0.026, 0.03);
      });
    }
    box(m.black, 0, 1.22, depth - 0.15, 0.03, 2.3, 0.07);
    box(tells.red, 0, 2.62, depth - 0.14, 0.9, 0.05, 0.04);
  });
  // ── the lamps' own fittings (the table's rows are in the hangar's metres) ──
  for (const f of CONTROL_FIXTURES) {
    if (f.kind === 'bank') {
      box(m.dark, f.at[0], f.at[1] + 0.07, f.at[2], f.size[0] + 0.26, 0.12, f.size[1] + 0.2);
      for (let k = 0; k < 8; k++) box(lamps.faces.white, f.at[0], f.at[1] - 0.005, f.at[2] - f.size[1] / 2 + (k + 0.5) * (f.size[1] / 8), f.size[0], 0.03, f.size[1] / 8 - 0.08, { shape: 'soft' });
    }
    if (f.kind === 'battle') {
      box(m.black, f.at[0], f.at[1] + 0.06, f.at[2], 0.26, 0.1, f.size[1] + 0.16);
      box(lamps.faces.red, f.at[0], f.at[1], f.at[2], f.size[0], 0.05, f.size[1], { shape: 'soft' });
    }
  }
  const furniture = kit.count();
  kit.build(scene);
  fittings.build(scene);
  const glass = new T.Mesh(new T.PlaneGeometry(half * 2, head - sill), new T.MeshStandardMaterial({ color: 0x0c1218, metalness: 0.9, roughness: 0.06, transparent: true, opacity: 0.12, depthWrite: false }));
  glass.position.set(0, Y + (sill + head) / 2, Z - 0.02);
  glass.userData.outside = true; // (a pane, not the room's metal)
  scene.add(glass);

  const crew = await createCrew(scene, CONTROL_CREW, { camera });
  displays.prime(readout(shipNow()));
  const spots = [
    { name: 'At the glass', position: [2.1, Y + 1.66, Z + 0.75], target: [0, 2, -12] },
    { name: 'Flight director', position: [0, Y + 1.94, Z + dais.z + 0.95], target: [0, 5.5, 0] },
    { name: 'Controllers', position: [-6.3, Y + 1.62, Z + 3.1], target: [3, Y + 1.0, Z + 1.2] },
    { name: 'From the hatch', position: [0, Y + 1.62, Z + depth - 0.75], target: [0, Y + 1.1, Z - 6] },
  ];
  camera.position.fromArray(spots[0].position);
  camera.lookAt(...spots[0].target);
  const walkable = (x, z) => {
    const lz = z - Z;
    if (lz < 2.75 && lz > 0.6 && desks.some((d) => Math.abs(x - d) < 0.82)) return false; // the desks and seats
    if (Math.abs(x) < 1.15 && lz > dais.z - 1.0 && lz < dais.z + 0.4) return false; // the plot
    return true;
  };
  let clock = 0;
  return {
    scene, camera, spots, walkable, bounds: [-half + 0.95, half - 0.95, Z + 0.55, Z + depth - 0.5],
    // (the booth's deck, in the hangar's own frame: whoever walks it stands on this)
    floor: Y,
    air: { ...bay.air, beams: [...bay.air.beams, ...beamsOf(CONTROL_FIXTURES, { drop: 3.1, spread: 0.9, strength: 0.45 })] },
    fixtures: CONTROL_FIXTURES, lamps, displays, crew, furniture, fittings, live: true,
    // (the way back: the hatch aft leads down to the flight deck)
    nearby: () => (camera.position.z > Z + depth - 1.6 && Math.abs(camera.position.x) < 1.1 && Math.cos(camera.rotation.y) < -0.3 ? 'hangar' : null),
    update(dt) {
      clock += dt;
      bay.update?.(dt);
      const state = readout(shipNow());
      lamps.set(lampOf(state.ship.alarm, clock));
      displays.step(dt, state);
      crew.update(dt);
    },
    dispose() {
      renderer.localClippingEnabled = clipped;
      crew.dispose();
      lamps.dispose();
      displays.dispose();
      kit.dispose();
      fittings.dispose();
      glass.geometry.dispose();
      glass.material.dispose();
      bay.dispose?.();
    },
  };
}
