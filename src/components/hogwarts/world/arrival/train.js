// The train at the platform (the design’s §4.2, beat one), built in code and
// merged into the station’s kit: a scarlet ten-wheeler with its boiler and
// bands, smokebox and door, chimney, dome and safety valves, spoked wheels
// under splashers, cylinders, slide bars and rods, a cab you can see the
// fire in, and a tender heaped with coal; and behind it the carriages, each
// with a gangway, bogies and trussing, doors with their handles, and eight
// compartments with glass in their windows, lit, with seats, racks and
// curtains inside. It stands still, so it is all one mesh a material.
//
// A stand-in no longer: the cast’s Express (§4.10) may still replace it, but
// this is drawn to be looked at. The site’s own engine: no railway’s number,
// name or crest.
//
// The frame of each builder: x along the train (the front at 0, the rest
// behind it at −x), y up from the rail’s top, z across (the platform at +z).
//
//   ENGINE: { length } m, buffer beam to the tender’s back
//   CARRIAGE: { length, gap, bays, pitch, first } and windowsOf(x1) → [x] the compartments’ windows
//   buildEngine(S, M) (S: ./build.js’s shapes at the buffer beam on the rail; M: the materials)
//   buildCarriage(S, M, rnd, { spare })  (spare: a phone’s carriage, without its racks, trussing, springs and vents)

import * as THREE from 'three';
import { pierced } from './build';
import { lumpy } from '../../../../lib/three/grain';

export const ENGINE = { length: 19.4, chimney: [-1.15, 4.55], valves: [-7.6, 3.95], cocks: [-1.9, 0.6, 1.1], cab: [-11.2, 2.3], headlamp: [-0.45, 3.62] };
export const CARRIAGE = { length: 17.5, gap: 0.9, bays: 8, pitch: 1.9375, first: 1.0, window: 1.3, sill: 2.05, head: 3.05 };
export const windowsOf = (x1) => Array.from({ length: CARRIAGE.bays }, (_, i) => x1 - CARRIAGE.first - CARRIAGE.pitch * (i + 0.5));

const TAU = Math.PI * 2;

// a spoked wheel on its axle’s end, about z: a tyre, a rim, spokes and a boss (and a balance weight on a driver)
function wheel(S, M, x, y, z, r, side, { spokes = 12, paint = M.red, weight = false, turn = 0 } = {}) {
  if (M.spare) spokes = Math.ceil(spokes / 2);
  S.ring(M.steel, x, y, z, r - 0.045, 0.045, 'z', { seg: 28, tube: 6 });
  S.ring(paint, x, y, z, r - 0.12, 0.05, 'z', { seg: 28, tube: 5 });
  S.cyl(paint, x, y, z, r * 0.2, r * 0.2, 0.2, 'z', { seg: 10 });
  S.cyl(M.steel, x, y, z + side * 0.11, r * 0.09, r * 0.09, 0.06, 'z', { seg: 8 });
  const len = r - 0.14;
  for (let i = 0; i < spokes; i++) {
    const a = turn + (i / spokes) * TAU;
    S.box(paint, x - Math.sin(a) * len * 0.5, y + Math.cos(a) * len * 0.5, z, 0.05, len, 0.045, { rz: a });
  }
  if (weight) S.cyl(paint, x, y, z + side * 0.01, r - 0.13, r - 0.13, 0.07, 'z', { seg: 8, from: Math.PI - turn - 0.55, arc: 1.1 });
}

// a buffer: its stock on the beam and its head
function buffer(S, M, x, y, z, dir) {
  S.cyl(M.black, x + dir * 0.2, y, z, 0.1, 0.12, 0.4, 'x', { seg: 10 });
  S.cyl(M.steel, x + dir * 0.43, y, z, 0.23, 0.23, 0.06, 'x', { seg: 16 });
}

// a lined panel: a gold rule round a rectangle on a side at z
function lining(S, M, x, y, z, w, h, t = 0.025) {
  S.box(M.gold, x, y + h / 2, z, w, t, 0.012);
  S.box(M.gold, x, y - h / 2, z, w, t, 0.012);
  S.box(M.gold, x - w / 2, y, z, t, h, 0.012);
  S.box(M.gold, x + w / 2, y, z, t, h, 0.012);
}

export function buildEngine(S, M) {
  const { red, black, steel, brass, copper } = M;
  const axle = 0.95; // m: the drivers’ centres over the rail
  const drivers = [-5.4, -7.5, -9.6];
  const boilerY = 2.55;

  // the frames, the buffer beam and its buffers, the hook and the lamps
  for (const s of [-1, 1]) S.box(black, -6.4, 0.9, s * 0.6, 12.2, 0.6, 0.05);
  S.box(red, -0.12, 1.08, 0, 0.2, 0.5, 2.7);
  for (const s of [-1, 1]) buffer(S, M, -0.05, 1.08, s * 0.87, 1);
  S.box(steel, 0.1, 1.0, 0, 0.22, 0.1, 0.06);
  for (let i = 0; i < 3; i++) S.ring(steel, 0.2, 0.86 - i * 0.12, 0, 0.07, 0.016, i % 2 ? 'z' : 'x', { seg: 10, tube: 4 });
  for (const [z, y] of [[-0.62, 1.42], [0.62, 1.42]]) {
    S.box(black, 0.02, y + 0.12, z, 0.18, 0.24, 0.18);
    S.cyl(M.lamp, 0.12, y + 0.12, z, 0.07, 0.07, 0.02, 'x', { seg: 12 });
    S.ring(steel, 0.02, y + 0.27, z, 0.06, 0.01, 'x', { seg: 8, tube: 4, arc: Math.PI });
  }
  for (const s of [-1, 1]) S.rod(black, [-0.05, 0.85, s * 0.45], [0.12, 0.25, s * 0.5], 0.03); // the guard irons

  // the running plate and its valance, dropping at the front to the beam
  S.box(black, -6.9, 1.44, 0, 11.4, 0.06, 2.72);
  S.box(black, -0.7, 1.36, 0, 1.0, 0.06, 2.72);
  S.box(black, -1.2, 1.4, 0, 0.06, 0.14, 2.72);
  for (const s of [-1, 1]) {
    S.box(red, -6.9, 1.35, s * 1.34, 11.4, 0.14, 0.04);
    S.box(M.gold, -6.9, 1.3, s * 1.362, 11.4, 0.02, 0.01);
  }

  // the wheels: a four-wheeled bogie, six coupled drivers under their splashers
  const pin = [0.26, -0.2]; // the crank pin off each driver’s centre
  for (const s of [-1, 1]) {
    for (const x of [-1.25, -3.05]) wheel(S, M, x, 0.48, s * 0.74, 0.48, s, { spokes: 9 });
    S.box(black, -2.15, 0.5, s * 0.9, 2.6, 0.2, 0.05);
    for (const x of drivers) {
      wheel(S, M, x, axle, s * 0.74, axle, s, { spokes: 16, weight: true, turn: Math.atan2(pin[0], -pin[1]) });
      // (the splasher: the arc of the wheel over the running plate, its face lined)
      const a = Math.acos((1.44 - axle) / 1.03);
      S.cyl(M.red2, x, axle, s * 0.74, 1.03, 1.03, 0.34, 'z', { seg: 20, open: true, from: Math.PI - a, arc: 2 * a });
      const face = new THREE.Shape();
      face.absarc(0, 0, 1.03, Math.PI / 2 - a, Math.PI / 2 + a, false);
      face.closePath();
      S.plate(red, face, 0.02, { at: [x, axle, s * 0.9] });
      S.ring(M.gold, x, axle, s * 0.915, 1.0, 0.012, 'z', { seg: 20, tube: 4, arc: 2 * a, turn: Math.PI / 2 - a });
      S.cyl(steel, x + pin[0], axle + pin[1], s * 0.92, 0.07, 0.07, 0.22, 'z', { seg: 8 });
      S.box(black, x - 0.95, 0.55, s * 0.74, 0.08, 0.5, 0.2); // the brake hanger and block
    }
    // the coupling rod through the three pins, and the connecting rod from the crosshead to the middle one
    S.box(steel, drivers[1] + pin[0], axle + pin[1], s * 0.93, 4.45, 0.13, 0.04);
    for (const x of drivers) S.cyl(steel, x + pin[0], axle + pin[1], s * 0.93, 0.12, 0.12, 0.05, 'z', { seg: 10 });
    S.rod(steel, [-3.75, axle, s * 1.02], [drivers[1] + pin[0], axle + pin[1], s * 1.02], 0.055, { seg: 6 });
    // the cylinder, its covers, the piston rod, the slide bars and the crosshead
    S.cyl(red, -1.9, axle, s * 1.08, 0.4, 0.4, 1.3, 'x', { seg: 18 });
    for (const x of [-1.22, -2.58]) S.cyl(black, x, axle, s * 1.08, 0.43, 0.43, 0.07, 'x', { seg: 18 });
    S.cyl(steel, -1.17, axle, s * 1.08, 0.16, 0.16, 0.05, 'x', { seg: 10 });
    S.box(red, -1.9, 1.38, s * 1.02, 1.2, 0.3, 0.5); // the steam chest over it
    S.rod(steel, [-2.6, axle, s * 1.08], [-3.7, axle, s * 1.08], 0.04);
    for (const dy of [-0.13, 0.13]) S.box(steel, -3.35, axle + dy, s * 1.08, 1.5, 0.05, 0.09);
    S.box(steel, -3.75, axle, s * 1.06, 0.26, 0.22, 0.14);
    S.box(black, -4.15, 1.15, s * 1.0, 0.08, 0.6, 0.3); // the motion bracket
    // the drain cocks under the cylinder, where the steam blows across the platform
    for (const x of [-1.4, -2.4]) S.rod(copper, [x, 0.58, s * 1.08], [x, 0.4, s * 1.2], 0.018);
    // the steps up to the cab and to the plate
    for (const [x, y] of [[-11.3, 0.55], [-11.3, 0.95], [-4.4, 0.85]]) S.box(black, x, y, s * 1.3, 0.5, 0.04, 0.24);
    S.box(black, -11.3, 0.95, s * 1.4, 0.04, 0.9, 0.04);
  }

  // the smokebox on its saddle, its door, hinges and dart; the boiler and its bands; the firebox
  S.box(black, -1.25, 1.65, 0, 1.1, 0.5, 1.3);
  S.cyl(black, -1.2, boilerY, 0, 0.98, 0.98, 1.5, 'x', { seg: 28 });
  S.ring(black, -0.45, boilerY, 0, 0.94, 0.045, 'x', { seg: 28, tube: 6 });
  S.ball(black, -0.44, boilerY, 0, 0.86, { sx: 0.2, seg: 20 });
  for (const dy of [-0.25, 0.25]) {
    S.box(steel, -0.27, boilerY + dy, 0.2, 0.03, 0.05, 1.25);
    S.cyl(steel, -0.3, boilerY + dy, 0.84, 0.035, 0.035, 0.12, 'y', { seg: 6 });
  }
  S.cyl(steel, -0.24, boilerY, 0, 0.06, 0.06, 0.08, 'x', { seg: 8 });
  S.rod(steel, [-0.2, boilerY, 0], [-0.2, boilerY - 0.26, 0.1], 0.016);
  S.rod(steel, [-0.17, boilerY, 0], [-0.17, boilerY - 0.2, -0.16], 0.016);
  S.cyl(red, -5.25, boilerY, 0, 0.92, 0.92, 6.6, 'x', { seg: 28 });
  for (const x of [-2.0, -3.6, -5.2, -6.8, -8.4]) S.cyl(brass, x, boilerY, 0, 0.935, 0.935, 0.06, 'x', { seg: 28, open: true });
  S.box(red, -9.35, 2.5, 0, 1.6, 2.1, 1.96);
  S.box(brass, -8.56, 2.5, 0, 0.05, 2.1, 1.98);

  // the chimney with its copper cap, the dome, the safety valves in their bonnet, the whistle
  S.cyl(black, -1.15, 3.57, 0, 0.3, 0.44, 0.2, 'y', { seg: 16 });
  S.cyl(black, -1.15, 4.02, 0, 0.27, 0.3, 0.72, 'y', { seg: 16 });
  S.cyl(copper, -1.15, 4.44, 0, 0.36, 0.27, 0.14, 'y', { seg: 16 });
  S.ring(copper, -1.15, 4.52, 0, 0.33, 0.035, 'y', { seg: 16, tube: 6 });
  S.cyl(M.soot, -1.15, 4.5, 0, 0.3, 0.3, 0.02, 'y', { seg: 16 });
  S.cyl(red, -4.9, 3.6, 0, 0.4, 0.44, 0.3, 'y', { seg: 18 });
  S.ball(red, -4.9, 3.75, 0, 0.4, { seg: 18, top: true, sy: 0.9 });
  S.ring(brass, -4.9, 3.47, 0, 0.44, 0.02, 'y', { seg: 18, tube: 4 });
  S.cyl(brass, -7.6, 3.7, 0, 0.17, 0.3, 0.5, 'y', { seg: 14 });
  S.ring(brass, -7.6, 3.95, 0, 0.17, 0.025, 'y', { seg: 14, tube: 5 });
  S.rod(brass, [-8.75, 3.55, 0.3], [-8.75, 3.95, 0.3], 0.03);
  S.cyl(brass, -8.75, 4.02, 0.3, 0.05, 0.05, 0.16, 'y', { seg: 8 });

  // the handrails on their stanchions down the boiler, round the smokebox’s front, and the pipes along the plate
  for (const s of [-1, 1]) {
    S.rod(steel, [-0.8, 3.0, s * 1.03], [-10.0, 3.0, s * 1.0], 0.02);
    for (let x = -1.0; x > -10; x -= 1.5) S.rod(steel, [x, 2.95, s * 0.9], [x, 3.0, s * 1.03], 0.016);
    S.rod(steel, [-0.8, 3.0, s * 1.03], [-0.4, 3.35, s * 0.6], 0.02);
    S.rod(copper, [-2.6, 1.62, s * 0.98], [-8.5, 1.62, s * 0.98], 0.035);
    S.rod(copper, [-2.6, 1.62, s * 0.98], [-2.3, 1.45, s * 1.0], 0.035);
    // a brass nameplate’s blank arc over the middle splasher (no name: the site’s own engine)
    S.box(brass, drivers[1], 2.06, s * 0.915, 1.3, 0.12, 0.02);
  }
  S.rod(steel, [-0.4, 3.35, -0.6], [-0.4, 3.35, 0.6], 0.02);
  // the head lamp: a black case with a brass bezel and a great warm lens (the glow the camera sees; the light on the
  // boiler front and the platform is a real one, station.js)
  S.box(black, -0.75, 3.62, 0, 0.26, 0.3, 0.26);
  S.cyl(M.lamp, -0.61, 3.62, 0, 0.12, 0.12, 0.03, 'x', { seg: 16 });
  S.ring(brass, -0.6, 3.62, 0, 0.13, 0.017, 'x', { seg: 16, tube: 5 });

  // the cab: side sheets with their windows cut out, the spectacle plate, a roof you can see under, the fire
  const cab = { x: -11.2, w: 2.2, y: 1.47, h: 2.1 };
  for (const s of [-1, 1]) {
    S.plate(red, pierced(cab.w, cab.h, [[0.12, 0.95, 0.9, 0.78, 0.22]]), 0.04, { at: [cab.x, cab.y, s * 1.36] });
    lining(S, M, cab.x, cab.y + 0.46, s * 1.385, cab.w - 0.3, 0.6);
    S.box(brass, cab.x + 0.12, cab.y + 0.93, s * 1.385, 0.98, 0.03, 0.02);
    S.rod(steel, [cab.x - 1.02, 1.6, s * 1.4], [cab.x - 1.02, 3.2, s * 1.4], 0.02); // the grab rail by the doorway
    S.rod(steel, [-12.4, 2.3, s * 1.3], [-12.9, 2.3, s * 1.3], 0.02);
  }
  S.plate(red, pierced(2.72, cab.h, [[-0.98, 1.2, 0.44, 0.56, 0.22], [0.98, 1.2, 0.44, 0.56, 0.22]]), 0.05, { at: [-10.12, cab.y, 0], ry: Math.PI / 2 });
  for (const s of [-1, 1]) S.box(M.fireglass, -10.13, cab.y + 1.48, s * 0.98, 0.02, 0.56, 0.44);
  const ra = Math.asin(1.46 / 2.3);
  S.cyl(M.roof2, cab.x - 0.15, 3.6 - 2.3 * Math.cos(ra), 0, 2.3, 2.3, cab.w + 0.6, 'x', { seg: 14, open: true, from: Math.PI * 1.5 - ra, arc: 2 * ra });
  for (const s of [-1, 1]) S.rod(black, [cab.x - 1.45, 3.6, s * 1.46], [cab.x + 1.15, 3.6, s * 1.46], 0.03);
  S.box(M.boards, cab.x - 0.2, 1.47, 0, cab.w + 0.6, 0.05, 2.6);
  // (the backhead: black iron, its gauges brass, the firehole open and bright)
  S.box(black, -10.25, 2.45, 0, 0.2, 1.9, 1.9);
  S.cyl(M.fire, -10.36, 1.95, 0, 0.26, 0.26, 0.02, 'x', { seg: 14 });
  S.ring(black, -10.36, 1.95, 0, 0.28, 0.04, 'x', { seg: 14, tube: 5 });
  for (const [y, z] of [[2.9, -0.3], [2.9, 0.3], [3.1, 0]]) S.cyl(brass, -10.37, y, z, 0.09, 0.09, 0.04, 'x', { seg: 10 });
  S.rod(copper, [-10.36, 2.6, -0.6], [-10.36, 3.2, -0.6], 0.025);
  S.rod(steel, [-10.4, 2.5, 0.55], [-10.75, 2.75, 0.55], 0.025); // the regulator
  for (const s of [-1, 1]) S.box(M.boards, cab.x - 0.55, 1.9, s * 1.05, 0.5, 0.06, 0.5); // the crew’s seats

  // the tender: frames and wheels with their axleboxes and springs, the tank lined, a flared top, the coal
  const t0 = -12.9;
  const t1 = -19.2;
  const tm = (t0 + t1) / 2;
  const tl = t0 - t1;
  S.box(black, tm, 1.02, 0, tl, 0.5, 2.3);
  S.box(red, tm, 2.15, 0, tl, 1.76, 2.7);
  for (const s of [-1, 1]) {
    S.box(black, tm, 0.8, s * 1.2, tl - 0.3, 0.75, 0.05);
    for (const x of [-14.1, -16.05, -18.0]) {
      wheel(S, M, x, 0.6, s * 0.74, 0.6, s, { spokes: 10 });
      S.box(black, x, 0.6, s * 1.25, 0.3, 0.3, 0.12);
      for (let k = 0; k < 4; k++) S.box(black, x, 0.86 + k * 0.035, s * 1.25, 1.1 - k * 0.2, 0.03, 0.1);
    }
    lining(S, M, tm, 2.15, s * 1.357, tl - 0.5, 1.3);
    lining(S, M, tm, 2.15, s * 1.357, tl - 0.7, 1.1, 0.012);
    // the flare along the top, the tool box and the step
    S.box(red, tm, 3.14, s * 1.42, tl, 0.3, 0.04, { rx: s * 0.42 });
    S.box(M.gold, tm, 3.03, s * 1.36, tl, 0.02, 0.012);
    S.box(black, t0 - 0.4, 0.6, s * 1.3, 0.5, 0.04, 0.24);
    buffer(S, M, t1 + 0.05, 1.08, s * 0.87, -1);
  }
  S.box(red, t1 - 0.06, 3.14, 0, 0.04, 0.3, 2.74, { rz: 0.42 });
  S.box(red, t1 + 0.05, 1.08, 0, 0.14, 0.5, 2.7);
  S.box(red, t0 - 0.05, 2.5, 0, 0.06, 1.2, 2.6);
  S.box(black, t0 - 0.9, 3.1, 0, 1.4, 0.3, 1.1); // the tool box across the front
  S.rod(steel, [t0 - 0.5, 3.3, 0.7], [t0 - 3.4, 3.6, 0.9], 0.02); // the fire irons, laid on the coal
  S.rod(steel, [t0 - 0.5, 3.3, 0.85], [t0 - 3.0, 3.55, 1.0], 0.02);
  S.cyl(black, t1 + 0.8, 3.1, 0, 0.3, 0.3, 0.18, 'y', { seg: 12 }); // the water filler
  // (the coal: a heap, lumps on it, each turned its own way)
  S.ball(M.coal, tm + 0.5, 2.9, 0, 1, { sx: 2.5, sy: 0.62, sz: 1.2, seg: 10, top: true });
  let k = 7;
  const rnd = () => ((k = (k * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < (M.spare ? 24 : 70); i++) {
    const u = rnd() * 2 - 1;
    const w = rnd() * 2 - 1;
    const r = 0.1 + rnd() * 0.14;
    const y = 2.92 + 0.6 * Math.sqrt(Math.max(0, 1 - u * u * 0.9 - w * w * 0.9));
    S.geo(M.coal, lumpy(r, { detail: 1, amount: 0.3, seed: i + 1 }), { at: [tm + 0.5 + u * 2.4, y, w * 1.12], rx: rnd() * 3, ry: rnd() * 3, s: [1, 0.7 + rnd() * 0.5, 1] });
  }
}

export function buildCarriage(S, M, rnd, { spare = false } = {}) {
  const { carRed, black, steel, brass } = M;
  const C = CARRIAGE;
  const L = C.length;
  const mid = -L / 2;
  const W = 1.4; // the side’s outer face from the middle
  const floor = 1.05;
  const top = 3.42;

  // the underframe, its trussing, the battery boxes, the bogies, the buffers and the gangways
  S.box(black, mid, 0.93, 0, L - 0.1, 0.24, 2.6);
  for (const s of [-1, 1]) {
    const pts = [[-4.2, 0.82], [-6.4, 0.38], [-11.1, 0.38], [-13.3, 0.82]];
    if (!spare) for (let i = 0; i < 3; i++) S.rod(black, [pts[i][0], pts[i][1], s * 0.95], [pts[i + 1][0], pts[i + 1][1], s * 0.95], 0.03);
    if (!spare) for (const x of [-6.4, -11.1]) S.rod(black, [x, 0.38, s * 0.95], [x, 0.82, s * 0.95], 0.035);
    S.box(black, -8.75, 0.56, s * 0.85, 1.7, 0.42, 0.55);
    S.box(M.boards, mid, 0.72, s * 1.5, L - 1.2, 0.04, 0.22); // the footboard
    for (const end of [0, -L]) buffer(S, M, end + (end ? 0.05 : -0.05), 1.08, s * 0.87, end ? -1 : 1);
  }
  S.cyl(black, -9.6, 0.52, 0, 0.24, 0.24, 1.1, 'x', { seg: 10 });
  for (const bx of [-2.7, -L + 2.7]) {
    S.box(black, bx, 0.55, 0, 0.36, 0.3, 2.1);
    for (const s of [-1, 1]) {
      S.box(black, bx, 0.5, s * 1.05, 3.1, 0.22, 0.08);
      for (const dx of [-1.15, 1.15]) {
        S.cyl(steel, bx + dx, 0.46, s * 0.74, 0.46, 0.46, 0.13, 'z', { seg: spare ? 10 : 20 });
        S.cyl(black, bx + dx, 0.46, s * 0.74, 0.36, 0.36, 0.15, 'z', { seg: spare ? 8 : 16 });
        S.cyl(steel, bx + dx, 0.46, s * 0.74, 0.1, 0.1, 0.2, 'z', { seg: 8 });
        S.box(black, bx + dx, 0.46, s * 1.1, 0.26, 0.3, 0.14);
        if (!spare) for (let k = 0; k < 3; k++) S.box(black, bx + dx, 0.68 + k * 0.03, s * 1.1, 0.9 - k * 0.18, 0.025, 0.09);
      }
    }
  }
  for (const end of [0.12, -L - 0.12]) {
    S.box(M.soot, end, 2.2, 0, 0.3, 2.1, 0.95);
    for (const dy of [-0.7, 0, 0.7]) S.box(black, end, 2.2 + dy, 0, 0.34, 0.05, 1.0);
  }

  // the roof: a low arc with its ends, ventilators down the middle, rain strips
  S.geo(M.roof, new THREE.CylinderGeometry(1.46, 1.46, L + 0.12, spare ? 8 : 20, 1, false, Math.PI, Math.PI), { at: [mid, top, 0], rz: -Math.PI / 2, s: [0.4, 1, 1] });
  for (let x = -1.6; x > -L + 1 && !spare; x -= 2.05) {
    S.cyl(black, x, top + 0.6, 0.35, 0.07, 0.09, 0.1, 'y', { seg: 8 });
    S.ball(black, x, top + 0.66, 0.35, 0.1, { sy: 0.5, seg: 8 });
  }
  for (const s of [-1, 1]) S.rod(black, [-0.3, top + 0.44, s * 0.95], [-L + 0.3, top + 0.44, s * 0.95], 0.02);

  // the sides: the panel under the windows, the cant rail over them, the pillars between, and the doors
  const openings = []; // [x middle, width, door?]
  openings.push([-0.5, 0.5, true]);
  for (let i = 0; i < C.bays; i++) openings.push([-C.first - C.pitch * (i + 0.5), C.window, false]);
  openings.push([-L + 0.5, 0.5, true]);
  const ends = [0, ...openings.flatMap(([x, w]) => [x + w / 2, x - w / 2]), -L];
  for (const s of [-1, 1]) {
    const z = s * (W - 0.035);
    S.box(carRed, mid, (floor + C.sill) / 2 - 0.05, z, L, C.sill - floor + 0.1, 0.07);
    S.box(carRed, mid, (C.head + top) / 2, z, L, top - C.head, 0.07);
    for (let i = 0; i < ends.length; i += 2) S.box(carRed, (ends[i] + ends[i + 1]) / 2, (C.sill + C.head) / 2, z, ends[i] - ends[i + 1], C.head - C.sill, 0.07);
    const face = s * (W + 0.006);
    for (const y of [1.14, C.sill - 0.03, C.head + 0.03]) S.box(M.gold, mid, y, face, L - 0.1, 0.028, 0.012);
    for (const [x, w, door] of openings) {
      // the frame round the opening, varnished, and the glass in it
      const h = C.head - C.sill;
      const cy = (C.sill + C.head) / 2;
      S.box(M.varnish, x, C.sill + 0.02, face, w + 0.08, 0.04, 0.03);
      S.box(M.varnish, x, C.head - 0.02, face, w + 0.08, 0.04, 0.03);
      for (const e of [-1, 1]) S.box(M.varnish, x + e * (w / 2 + 0.02), cy, face, 0.04, h, 0.03);
      S.box(M.glass, x, cy, s * (W - 0.05), w, h, 0.012);
      if (!door) {
        // (the sliding ventilator across its top)
        S.box(M.varnish, x, C.head - 0.24, face, w, 0.03, 0.03);
        S.box(M.varnish, x, C.head - 0.12, s * (W - 0.02), 0.03, 0.22, 0.03);
      } else {
        // the door: its edges, the handle and the grab rail, the step under it
        for (const e of [-1, 1]) S.box(M.soot, x + e * 0.36, (floor + top) / 2 - 0.1, face, 0.018, top - floor - 0.3, 0.008);
        S.box(M.soot, x, top - 0.25, face, 0.72, 0.018, 0.008);
        S.box(brass, x + 0.27, 1.95, s * (W + 0.03), 0.12, 0.03, 0.05);
        S.rod(brass, [x - 0.42, 1.7, s * (W + 0.05)], [x - 0.42, 2.7, s * (W + 0.05)], 0.016);
        for (const y of [1.7, 2.7]) S.rod(brass, [x - 0.42, y, s * W], [x - 0.42, y, s * (W + 0.05)], 0.014);
        S.box(M.boards, x, 0.42, s * 1.5, 0.7, 0.04, 0.24);
      }
    }
  }
  for (const end of [-0.035, -L + 0.035]) {
    for (const s of [-1, 1]) S.box(carRed, end, (floor + top) / 2, s * 0.95, 0.07, top - floor, 0.9);
    S.box(carRed, end, 3.3, 0, 0.07, 0.24, 1.0);
  }

  // inside, lit: the floor and the ceiling, the corridor’s wall, and a compartment a window
  const I = M.inside;
  S.box(I.floor, mid, floor + 0.025, 0, L - 0.16, 0.05, 2.64);
  S.box(I.ceiling, mid, top - 0.03, 0, L - 0.16, 0.04, 2.6);
  const corridor = -0.62;
  S.box(I.wood, mid, (floor + top) / 2, corridor, C.pitch * C.bays, top - floor, 0.05);
  const roomW = W - 0.09 - corridor; // m across a compartment
  const roomZ = (W - 0.09 + corridor) / 2;
  for (let i = 0; i <= C.bays; i++) {
    const x = -C.first - C.pitch * i;
    S.box(I.wood, x, (floor + top) / 2, roomZ, 0.06, top - floor, roomW);
    // a seat each side of the partition, facing the next: the base, the cushion, the back and its headrest
    for (const d of [-1, 1]) {
      if ((i === 0 && d > 0) || (i === C.bays && d < 0)) continue;
      const bx = x + d * 0.32;
      S.box(I.wood, bx, floor + 0.2, roomZ, 0.52, 0.36, roomW - 0.1);
      S.box(I.cloth, bx, floor + 0.46, roomZ, 0.56, 0.16, roomW - 0.08);
      S.box(I.cloth, x + d * 0.1, floor + 0.95, roomZ, 0.14, 0.86, roomW - 0.08, { rz: d * 0.1 });
      S.box(I.linen, x + d * 0.14, floor + 1.28, roomZ, 0.06, 0.24, roomW - 0.2, { rz: d * 0.1 });
      // the rack over it on its brackets, and now and then a trunk left on it
      if (!spare) for (const dz of [-0.2, 0.05]) S.rod(I.brass, [x + d * (0.28 + dz * 0.6), 2.82, corridor + 0.06], [x + d * (0.28 + dz * 0.6), 2.82, W - 0.12], 0.014);
      if (!spare) for (const z of [corridor + 0.25, W - 0.3]) S.rod(I.brass, [x + d * 0.04, 2.7, z], [x + d * 0.36, 2.82, z], 0.014);
      if (rnd() > 0.6) S.box(I.trunk, x + d * 0.22, 2.97, roomZ + (rnd() - 0.5) * 0.7, 0.36, 0.26, 0.7);
    }
    if (i === C.bays) continue;
    const cx = x - C.pitch / 2;
    // the lamp in the ceiling, the curtains drawn back at the window, the corridor’s door
    S.ball(M.lampglass, cx, top - 0.1, roomZ, 0.08, { seg: spare ? 5 : 8 });
    if (!spare) S.cyl(I.brass, cx, top - 0.04, roomZ, 0.1, 0.07, 0.03, 'y', { seg: 10 });
    for (const e of [-1, 1]) S.box(I.curtain, cx + e * (C.window / 2 + 0.02), (C.sill + C.head) / 2 + 0.02, W - 0.11, 0.2, C.head - C.sill + 0.12, 0.04);
    if (!spare) S.rod(I.brass, [cx - C.window / 2 - 0.14, C.head + 0.06, W - 0.11], [cx + C.window / 2 + 0.14, C.head + 0.06, W - 0.11], 0.012);
    S.box(I.dark, cx, floor + 1.0, corridor + 0.03, 0.7, 1.9, 0.02);
    S.box(I.pane, cx, floor + 1.45, corridor + 0.045, 0.5, 0.8, 0.012);
  }
}
