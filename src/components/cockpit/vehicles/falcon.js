// The Millennium Falcon's cockpit, from the pilot's seat (on the left; Chewie
// is in the co-pilot's, on the right). The canopy is the Falcon's: a cone of
// glass ahead held in a spider's web of frame (rings, and struts between
// them, staggered ring to ring), over a wraparound console of switches,
// little screens and dials, the two yokes, and the hyperdrive levers between
// the seats (click them to go). Out of the glass, a desert planet under two
// suns. You're Han: the game's own (./pilot.js), your hands on the yoke.
// Going: you lean in and push the levers home, Chewie's hand on them with
// yours, he roars, the stars stretch into lines, the blue tunnel, the jump
// presses you back into the seat, and the flash.
//
// The cockpit's floor is y = 0; the canopy's axis runs down −z at x = 0,
// between the seats. Units are metres.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { blinkers, consoleMaps, consoleMat, glassMat, glowSprite, plated, platingMaps, rng, roundedBox, screen } from '../kit';
import { hyperspace, sky } from '../space';
import { world as planet } from '../planetAir';
import { loadCrew, loadGameCrew, nudge, nudgeWorld, prefetchGameCrew } from '../crew';
import { clamp01, plan as planOf, smooth } from '../timeline';
import { loadPilot } from '../pilot';
import { falconHands, falconYoke } from '../hands';
import { falconCanopy } from './falconCanopy';
import { falconDetail } from './falconDetail';
import { controls } from './falconYoke';
import { grid, numbers, scope } from './falconScreens';
import { consoles, seats, trimmings } from './falconCabin';
import { falconHull, hullForSeat } from './falconHull';
import { boltField, merged, placed } from './falconParts';
import { aimBone, reach, rotateWorld } from '../../../lib/three/ik';
import { grain } from '../../../lib/three/grain';
import { shadowRadius } from '../levels';
import { scanned } from '../parts';
import { dimmer } from '../dim';
import { loadTexture } from '../../../lib/three/textures';

const EYE = [-0.42, 1.16, 0.3];
// the canopy: a cone down −z, from its back ring to its front
const AXIS_Y = 1.24;
const Z0 = -0.32;
const Z1 = -1.86;
const R0 = 1.12;
const R1 = 0.34;
const GLASS = (100 * Math.PI) / 180; // the glass reaches this far round from the top, each side
const SUNS = [
  [-0.4, 0.3, -1],
  [-0.34, 0.25, -1],
];

// the launch: the stars stretch until SNAP (ms), then the tunnel
const SUN_HALO = 0.1; // the halo round the brighter sun, at its fullest
const SNAP = 2150;
// how far ahead of the seats the hyperdrive levers' pedestal stands (in reach
// of the game's Han leaning in), and your yoke's handles (in his hands sat
// back, the elbows bent, as a pilot holds one)
const LEVER_Z = -0.3;
const YOKE_Z = -0.1;
// a palm over a knob, not in it
const PAW_LIFT = new THREE.Vector3(0.012, 0.035, 0);
const PALM_LIFT = new THREE.Vector3(-0.005, 0.006, 0);
// your right hand on the levers' knobs: palm down over them, forefinger to
// little finger across them, the wrist back and up, the fingers closed on them
const ON_KNOBS = { axis: new THREE.Vector3(1, 0, 0), back: new THREE.Vector3(0.25, 0.5, 0.83).normalize(), curl: 0.12 };
// (how much harder the hands close on the yoke at full boost, and the ease
// of the grip now and then: radians on each finger's joints)
const SQUEEZE = 0.14;
const EASE = 0.02;
const PLAN = planOf('falcon');

const coneR = (u) => R0 + (R1 - R0) * u;
const coneZ = (u) => Z0 + (Z1 - Z0) * u;
// a point on the cone: `u` along it (0 back, 1 front), `a` round from the top
const conePoint = (u, a, inset = 0) => {
  const r = coneR(u) - inset;
  return new THREE.Vector3(Math.sin(a) * r, AXIS_Y + Math.cos(a) * r, coneZ(u));
};

export function prefetch() {
  prefetchGameCrew('chewie');
  prefetchGameCrew('han');
}

// the cone's surface between two of its rings, from angle a0 round to a1
function coneShell(u0, u1, a0, a1, inset = 0, segs = 64) {
  const r0 = coneR(u0) - inset;
  const r1 = coneR(u1) - inset;
  const h = Math.abs(coneZ(u1) - coneZ(u0));
  const g = new THREE.CylinderGeometry(r1, r0, h, segs, 1, true, a0, a1 - a0);
  g.rotateX(-Math.PI / 2);
  g.translate(0, AXIS_Y, (coneZ(u0) + coneZ(u1)) / 2);
  return g;
}

// the trim's scanned paint (the X-wing frame's, ./xwing.js's FRAME_SCAN): how many times over a face, and its tint
const TRIM_SCAN = { repeat: 2, tint: 0x55585e };

export async function build({ rich, level, coarse, renderer, reduced = false, pilot: seated = false }) {
  const inside = new THREE.Group();
  const outside = new THREE.Group();
  const r = rng(7);
  // you, as the game's Han (./pilot.js), fetched beside everything else; not
  // at the lowest level, which has the cockpit as it was
  const pilotLoad = seated && level?.id !== 'low' ? loadPilot('han', { eye: EYE, hips: [-0.42, 0.56, 0.36], level: level?.id }).catch(() => null) : null;
  const hullLoad = hullForSeat(level?.id).catch(() => null);

  // ── materials ──
  const hullMaps = platingMaps({ base: '#6c7076', cols: 5, rows: 4, seed: 12, grime: 0.45, scuffs: 70 });
  const darkMaps = platingMaps({ base: '#202328', cols: 3, rows: 2, seed: 4, grime: 0.35, rivets: false });
  const hull = plated(hullMaps, { rx: 3, ry: 2 });
  const darkHull = plated(darkMaps, { rx: 2, ry: 2, color: 0xc8ccd2 });
  const frameMat = grain(new THREE.MeshStandardMaterial({ color: 0x2c3038, roughness: 0.42, metalness: 0.65 }), 'metal', { repeat: 8, strength: 0.85 });
  const trim = grain(new THREE.MeshStandardMaterial({ color: 0x2b2d32, roughness: 0.5, metalness: 0.7 }), 'metal', { repeat: 6, strength: 0.7 });
  // (the desk's, the controls' and the seats' metal in a scanned, chipped paint once its maps have come, ../parts.js:
  // the X-wing's frame's, tinted to this trim's own dark grey)
  scanned(trim, 'frame-paint', { level: level?.id ?? 'high', repeat: TRIM_SCAN.repeat, root: 'models/cockpit/parts/tex' })
    .then((m) => m.color.set(TRIM_SCAN.tint))
    .catch(() => {});
  // (black paint on the knobs, clamps and conduit: nearly no metal, so the trim's bare edges read against it)
  const black = grain(new THREE.MeshStandardMaterial({ color: 0x141518, roughness: 0.66, metalness: 0.12 }), 'metal', { repeat: 6, strength: 0.6 });
  // (brushed, not a mirror: a polished one caught the jump's light as a white bar)
  const chrome = grain(new THREE.MeshStandardMaterial({ color: 0xb9bcc0, roughness: 0.34, metalness: 1 }), 'metal', { repeat: 8, strength: 0.45 });
  const rubber = grain(new THREE.MeshStandardMaterial({ color: 0x18191c, roughness: 0.9, metalness: 0 }), 'plaster', { repeat: 8, strength: 0.6 });
  const redPlastic = grain(new THREE.MeshStandardMaterial({ color: 0x9c2219, roughness: 0.35, metalness: 0 }), 'plaster', { repeat: 4, strength: 0.4 });
  const faces = [0, 1, 2, 3, 4].map((k) => consoleMat(consoleMaps({ w: 512, h: 320, seed: 30 + k, base: k % 2 ? '#202328' : '#26292e', lit: 0.3 + k * 0.04 }), { glow: 1.25 }));

  // ── the canopy ──
  const canopy = falconCanopy({ point: conePoint, radius: coneR, z: coneZ, shell: coneShell, glass: GLASS, axisY: AXIS_Y, lite: level?.id === 'low' });
  const frame = new THREE.Mesh(canopy.frame, frameMat);
  frame.castShadow = true;
  inside.add(frame);
  const glassM = glassMat({ opacity: 0.05, rim: 0.28, smudge: 0.45 });
  const glass = new THREE.Mesh(coneShell(0, 1, -GLASS - 0.15, GLASS + 0.15, 0.004, 96), glassM);
  glass.renderOrder = 10;
  inside.add(glass);
  const nose = new THREE.Mesh(new THREE.CircleGeometry(R1, 48), glassM);
  nose.position.set(0, AXIS_Y, Z1);
  nose.renderOrder = 10;
  inside.add(nose);
  // the hull under the glass, and the cockpit's tube behind the canopy
  const lower = new THREE.Mesh(coneShell(0, 1, GLASS, Math.PI * 2 - GLASS, 0.01, 48), darkHull);
  lower.material.side = THREE.DoubleSide;
  inside.add(lower);
  const tubeLen = 1.9;
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(R0, R0, tubeLen, 64, 1, true), hull);
  tube.geometry.rotateX(-Math.PI / 2);
  tube.geometry.translate(0, AXIS_Y, Z0 + tubeLen / 2);
  tube.material.side = THREE.BackSide;
  inside.add(tube);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3.2), plated(platingMaps({ base: '#2e3136', cols: 6, rows: 8, seed: 2, grime: 0.6 }), { rx: 1, ry: 1 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0.02, 0.2);
  inside.add(floor);

  // ── overhead: switch banks arcing over your head, behind the canopy ──
  const over = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const a = -0.75 + i * 0.5;
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.7), faces[(i + 2) % faces.length]);
    const rr = R0 - 0.03;
    p.position.set(Math.sin(a) * rr, AXIS_Y + Math.cos(a) * rr, 0.12);
    p.lookAt(0, AXIS_Y, 0.12);
    over.add(p);
  }
  inside.add(over);

  // ── the console, wrapping round the front ──
  const segs = [
    { x: -0.98, w: 0.46, yaw: 0.66, z: -0.36, y0: 0.74, rise: 0.32, run: 0.16 },
    { x: -0.5, w: 0.6, yaw: 0.16, z: -0.6 },
    { x: 0, w: 0.4, yaw: 0, z: -0.72, y0: 0.7, rise: 0.24, run: 0.28 },
    { x: 0.5, w: 0.6, yaw: -0.16, z: -0.6 },
    { x: 0.98, w: 0.46, yaw: -0.66, z: -0.36, y0: 0.74, rise: 0.32, run: 0.16 },
  ];
  // (framed, plated and vented: ./falconCabin.js; onFace(k, u, v, lift) a place on
  // face k, (u, v) from its middle in metres, lifted off it by `lift`)
  const desk = consoles(segs, { faces, body: darkHull, trim, black });
  inside.add(desk.group);
  const { onFace, faceQuat, faces: consoleFaces } = desk;

  // screens on the console, recessed 19 mm inside hollow hooded cowlings
  const screens = [];
  const SCREENS = [
    { draw: scope, w: 0.13, h: 0.105, k: 1, u: 0.12, v: 0.04, fps: 24 },
    { draw: grid, w: 0.13, h: 0.1, k: 2, u: 0, v: 0.03, fps: 20 },
    { draw: numbers, w: 0.12, h: 0.1, k: 3, u: -0.12, v: 0.04, fps: 4 },
    { draw: scope, w: 0.1, h: 0.08, k: 0, u: 0.06, v: 0.06, fps: 24 },
  ];
  const screenPx = level?.id === 'high' || level?.id === 'ultra' ? 512 : 256;
  const hoodMat = grain(new THREE.MeshStandardMaterial({ color: 0x0a0b0d, roughness: 0.94, metalness: 0.05 }), 'plaster', { repeat: 6, strength: 0.4 });
  const hoods = SCREENS.flatMap(({ draw, w, h, k, u, v, fps }) => {
    const s = screen(w, h, draw, { px: screenPx, fps, glow: 1.25 });
    s.mesh.position.copy(onFace(k, u, v, 0.025));
    s.mesh.quaternion.copy(faceQuat(k));
    inside.add(s.mesh);
    screens.push(s);
    const q = faceQuat(k);
    return [
      placed(roundedBox(w + 0.03, h + 0.03, 0.012, 0.004, 1), onFace(k, u, v, 0.006), q),
      placed(roundedBox(w + 0.03, 0.016, 0.034, 0.003, 1), onFace(k, u, v - (h + 0.016) / 2, 0.027), q),
      placed(roundedBox(0.016, h, 0.034, 0.003, 1), onFace(k, u - (w + 0.016) / 2, v, 0.027), q),
      placed(roundedBox(0.016, h, 0.034, 0.003, 1), onFace(k, u + (w + 0.016) / 2, v, 0.027), q),
      placed(roundedBox(w + 0.03, 0.016, 0.044, 0.003, 1), onFace(k, u, v + (h + 0.016) / 2, 0.032), q),
    ];
  });
  inside.add(new THREE.Mesh(merged(hoods), hoodMat));
  inside.add(new THREE.Mesh(merged(canopy.seals), black));

  // rows of toggles on the faces: one draw for all of them
  const togGeo = mergeGeometries([new THREE.CylinderGeometry(0.0028, 0.0028, 0.026, 6).translate(0, 0.013, 0), new THREE.SphereGeometry(0.005, 8, 6).translate(0, 0.027, 0)]);
  togGeo.rotateX(Math.PI / 2); // standing out of the face (its +z)
  const togs = [];
  // [face, across, up, how many]
  const rows = [
    [0, 0, -0.08, 9],
    [0, 0, -0.12, 9],
    [1, -0.12, -0.08, 9],
    [1, -0.12, -0.12, 9],
    [1, 0.13, -0.1, 6],
    [2, 0, -0.13, 11],
    [3, 0.12, -0.08, 9],
    [3, 0.12, -0.12, 9],
    [3, -0.13, -0.1, 6],
    [4, 0, -0.08, 9],
    [4, 0, -0.12, 9],
  ];
  const flip = new THREE.Quaternion();
  for (const [k, u0, v, n] of rows) {
    const q = faceQuat(k);
    for (let i = 0; i < n; i++) {
      flip.setFromEuler(new THREE.Euler(r() < 0.45 ? 0.35 : -0.35, 0, 0));
      togs.push(new THREE.Matrix4().compose(onFace(k, u0 + (i - (n - 1) / 2) * 0.021, v, 0.004), q.clone().multiply(flip), new THREE.Vector3(1, 1, 1)));
    }
  }
  // the finer things (./falconDetail.js): rivets, conduit, knobs, and the
  // overhead banks' switches, drawn with these
  const detail = falconDetail({ cone: { point: conePoint, z: coneZ, r: coneR, glass: GLASS, r0: R0, z0: Z0 }, onFace, faceQuat, overhead: over.children, mats: { trim, black } });
  inside.add(detail.group);
  togs.push(...detail.toggles);
  const toggles = new THREE.InstancedMesh(togGeo, chrome, togs.length);
  togs.forEach((m, i) => toggles.setMatrixAt(i, m));
  inside.add(toggles);

  // status lights along the shelves under the glass
  const spots = [];
  for (const { shelf, w } of consoleFaces) {
    const n = Math.round(w / 0.05);
    for (let i = 0; i < n; i++) {
      const p = new THREE.Vector3((i / (n - 1) - 0.5) * (w - 0.04), 0.0165, (i % 2 ? 0.03 : -0.02)).applyMatrix4(shelf.matrixWorld);
      spots.push([p.x, p.y, p.z]);
    }
  }
  const lights = blinkers(spots, { size: 0.0045, normal: [0, 1, 0.2], seed: 3 });
  inside.add(lights.mesh);

  // ── the controls: the yokes and the hyperdrive levers (./falconYoke.js) ──
  // (yours out on a long column, its handles where Han's hands are, sat back:
  // his seat is further back than Chewie's; each one's bar and handles on a
  // pivot at the column's end, so it turns and comes back as you fly)
  const slotMat = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 1 });
  const ctl = controls({ mats: { trim, black, rubber, red: redPlastic, slot: slotMat, pedestal: darkHull }, z: YOKE_Z, lever: LEVER_Z, level: level?.id });
  inside.add(ctl.group);
  const { levers, knobAt, ring: leverRing } = ctl;
  const pedTop = new THREE.Mesh(new THREE.PlaneGeometry(0.19, 0.26), faces[2]);
  pedTop.rotation.x = -Math.PI / 2 + 0.3;
  pedTop.position.set(0, 0.8735, LEVER_Z);
  inside.add(pedTop);

  // ── the seats: Chewie's beside you, the edge of your own (./falconCabin.js) ──
  const chairs = seats({ trim, black, level: level?.id });
  inside.add(chairs.group);

  // side walls: switch banks beside each seat
  const walls = [-1, 1].map((sx) => {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.4), faces[sx < 0 ? 0 : 4]);
    wall.position.set(sx * 1.0, 0.95, 0.12);
    wall.rotation.y = -sx * (Math.PI / 2 - 0.4);
    wall.rotation.x = -0.12;
    inside.add(wall);
    return wall;
  });

  // what the cabin's crowded with: rails, covers and labels on the rows, bezels
  // on the screens, frames on the banks, ribs and panels down the tube; and
  // every bolt in it, one draw (./falconCabin.js)
  const panelMat = plated(platingMaps({ base: '#8a8d92', cols: 4, rows: 3, seed: 18, grime: 0.4, scuffs: 60 }), { rx: 1, ry: 1 });
  const lite = level?.id === 'low';
  const trims = trimmings({ onFace, faceQuat, rows, screens: SCREENS, overhead: over.children, walls, mats: { trim, red: redPlastic, black, frame: frameMat, panel: panelMat }, r0: R0, z0: Z0, axisY: AXIS_Y, lite });
  inside.add(trims.group);
  if (!lite) inside.add(boltField([...desk.bolts, ...chairs.bolts, ...trims.bolts, ...canopy.bolts], trim));

  // ── Chewie ──
  // (sat up, head turned a little towards the window; as the launch comes
  // he leans in over the console, his arm out to the levers with yours,
  // and his head comes round to the stars: `launch`, 0…1, set each frame)
  const launch = { k: 0 };
  // (the 2017 game's own Chewbacca, sat at the controls by the game's
  // driver's clip; the cockpit's Meshy one stands in if he won't load. The
  // same lean, look and reach on either: on the game's skeleton, about the
  // cockpit's own directions, as its bones' axes are not Meshy's)
  const across = new THREE.Vector3(1, 0, 0); // (to his right: he faces −z)
  const up = new THREE.Vector3(0, 1, 0);
  const seatAt = { height: 2.28, hips: [0.54, 0.56, 0.17] };
  // (his hand on the right-hand lever, yours on the other two: his palm over
  // its knob, the wrist short of it back along his arm)
  const paw = new THREE.Vector3();
  const pawKnob = new THREE.Vector3();
  const pawShoulder = new THREE.Vector3();
  const toKnob = new THREE.Vector3();
  const idxPos = new THREE.Vector3();
  const pkyPos = new THREE.Vector3();
  const acrossNow = new THREE.Vector3();
  const acrossWant = new THREE.Vector3();
  const PAW_POLE = new THREE.Vector3(0.45, -0.85, 0.55);
  const chewie =
    (await loadGameCrew('chewie', {
      ...seatAt,
      // (the X-34 driver's clip sits him a quarter turn from the way he
      // stands: a quarter back, and he faces down −z, to the window)
      clip: 'ride.landspeeder',
      face: Math.PI / 2,
      pose: (b) => {
        const k = launch.k;
        // (seated back in his pan with gentle forward lean so his chest/fur stay clear of the right console)
        nudgeWorld(b.Spine, across, -0.16);
        nudgeWorld(b.Spine1, across, -(0.14 + k * 0.15));
        nudgeWorld(b.Spine2, across, -(k * 0.05));
        nudgeWorld(b.Head, up, 0.12 - k * 0.3);
        nudgeWorld(b.Head, across, 0.22 - k * 0.08);
        // the left arm (toward the middle of the console) out to the levers,
        // elbow angled outward/down on his side and palm oriented over knob 2
        if (k > 0.001 && b.LeftArm) {
          if (b.LeftShoulder) nudgeWorld(b.LeftShoulder, up, k * 0.18);
          knobAt(2, pawKnob).add(PAW_LIFT);
          paw.copy(pawKnob);
          b.LeftArm.getWorldPosition(pawShoulder);
          paw.add(pawShoulder.sub(paw).setLength(0.135));
          reach(b.LeftArm, b.LeftForeArm, b.LeftHand, paw, PAW_POLE, k);
          if (b.LeftHandMiddle1) {
            toKnob.copy(pawKnob).sub(paw).normalize();
            aimBone(b.LeftHand, b.LeftHandMiddle1, toKnob, k);
            if (b.LeftHandIndex1 && b.LeftHandPinky1) {
              b.LeftHandIndex1.getWorldPosition(idxPos);
              b.LeftHandPinky1.getWorldPosition(pkyPos);
              acrossNow.copy(pkyPos).sub(idxPos).addScaledVector(toKnob, -pkyPos.clone().sub(idxPos).dot(toKnob));
              acrossWant.crossVectors(up, toKnob);
              if (acrossNow.lengthSq() > 1e-8 && acrossWant.lengthSq() > 1e-8) {
                acrossNow.normalize();
                acrossWant.normalize();
                const roll = Math.atan2(idxPos.crossVectors(acrossNow, acrossWant).dot(toKnob), acrossNow.dot(acrossWant));
                rotateWorld(b.LeftHand, toKnob, roll, k);
              }
            }
          }
        }
      },
    })) ??
    (await loadCrew('chewie', {
      clip: 'sit',
      ...seatAt,
      rough: 0.95,
      pose: (b) => {
        const k = launch.k;
        nudge(b.Spine01, -0.08 + k * 0.22, 0, -k * 0.06);
        nudge(b.Spine02, k * 0.1, 0, 0);
        nudge(b.Head, -0.05 - k * 0.12, 0.12 - k * 0.3, 0);
        // the left arm (toward the middle of the console) forward and down to the levers
        nudge(b.LeftArm, -k * 1.1, k * 0.25, k * 0.2);
        nudge(b.LeftForeArm, -k * 0.35, 0, 0);
      },
    }));
  if (chewie) inside.add(chewie.group);
  // and you: Han, his hands on your yoke
  const pilot = await pilotLoad;
  if (pilot) inside.add(pilot.group);
  // The ship round it, out of the glass, fetched alongside the crew.
  inside.add((await hullLoad) ?? falconHull({ mat: plated(hullMaps, { color: 0x9d9a92 }), greeble: darkHull, lite: level?.id === 'low' }).group);

  // ── light ──
  // (no hemisphere and no fill: the one picture's rule, docs/health/RULES.md, "Photoreal". The cabin is lit by
  // the sun through the glass, its own lamps, the jump's light and what its box probe takes of them)
  // the key: the brighter sun, in through the glass from where it hangs (the
  // same way, four metres off: the flight's cabin rig turns it about that reach)
  const sunDir = new THREE.Vector3(...SUNS[0]).normalize();
  const key = new THREE.DirectionalLight(0xffe2b8, 2.4);
  key.target.position.set(0, 0.9, -0.3);
  key.position.copy(sunDir).multiplyScalar(4).add(key.target.position);
  inside.add(key, key.target);
  if (rich) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    key.castShadow = true;
    // (the level's map, ./levels.js; softened over the same width at any size)
    const map = level?.shadows || 1024;
    key.shadow.mapSize.set(map, map);
    key.shadow.radius = shadowRadius(level);
    const c = key.shadow.camera;
    c.left = -1.6;
    c.right = 1.6;
    c.top = 1.6;
    c.bottom = -1.6;
    c.near = 0.5;
    c.far = 8;
    key.shadow.bias = -0.0008;
    key.shadow.normalBias = 0.02;
    frame.castShadow = true;
    inside.traverse((o) => {
      if (o.isMesh && o !== glass && o !== nose) o.receiveShadow = true;
    });
    // Chewie throws a shadow on the console, but takes none on fur/hair cards (shadow maps
    // make speckles); Han's sleeves/hands take canopy shadows
    chewie?.group.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = false;
    });
    pilot?.group.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = !/hair|fur/i.test(o.material?.name ?? o.name);
    });
  }
  const panelGlow = new THREE.PointLight(0xffc98a, 0.9, 2.2, 1.6);
  panelGlow.position.set(0, 1.0, -0.55);
  inside.add(panelGlow);
  const dome = new THREE.PointLight(0xffe0c0, 1.6, 3.2, 1.4);
  dome.position.set(0, 1.95, 0.6);
  inside.add(dome);
  const jump = new THREE.DirectionalLight(0x3b88ff, 0);
  jump.position.set(0, 1.85, -3.2);
  jump.target.position.set(0, 0.85, 0.2);
  inside.add(jump, jump.target);
  if (rich) {
    jump.castShadow = true;
    const jMap = Math.min(1024, level?.shadows || 1024);
    jump.shadow.mapSize.set(jMap, jMap);
    jump.shadow.radius = shadowRadius(level);
    Object.assign(jump.shadow.camera, { left: -1.6, right: 1.6, top: 1.6, bottom: -1.6, near: 0.5, far: 8 });
    jump.shadow.bias = -0.0008;
    jump.shadow.normalBias = 0.02;
  }
  const jumpBounce = new THREE.PointLight(0x3b88ff, 0, 12, 1.4);
  jumpBounce.position.set(-0.8, 1.35, -1.5);
  inside.add(jumpBounce);

  // ── outside: the desert planet and its two suns ──
  const space = sky({ seed: 11, nebula: ['#23356a', '#5b2a5e'], band: [0.6, 1, -0.2], count: Math.round(5200 * (level?.stars ?? 1)) });
  outside.add(space.group);
  const small = coarse || Math.min(window.innerWidth, window.innerHeight) < 600;
  // (decoded off the main thread, and shared with the universe map's planets)
  const tex = await loadTexture(`/textures/universe/breakingbad${small ? '-sm' : ''}.webp`, { color: true }).catch(() => null);
  // (its air a shell marched through and thin dust clouds over the sand: ../planetAir.js)
  const world = planet({ map: tex, radius: 900, sun: [-0.7, 0.45, 0.55], atmosphere: '#a6bcff', dusk: '#ff9a52', strength: 0.7, fall: 6, tint: 0xf3dcc0, clouds: 0.22, steps: rich ? 8 : 4 });
  world.group.position.set(820, -820, -1900);
  world.body.rotation.set(0.3, 2.2, 0.15);
  outside.add(world.group);
  // (faded with the suns as the jump takes them, not gone in a frame)
  const dimWorld = dimmer(world.group);
  const suns = SUNS.map((d, i) => {
    const s = glowSprite(i ? '#ffd9a8' : '#fff4dc', i ? 120 : 170, 1);
    s.position.set(...d).normalize().multiplyScalar(1500);
    outside.add(s);
    return s;
  });
  // (the light round the brighter sun: a lens's, so small and faint; it was 900 across at 0.22, a haze over the glass)
  const sunHalo = glowSprite('#ffcf8f', 520, SUN_HALO);
  sunHalo.position.copy(suns[0].position);
  outside.add(sunHalo);
  const hyper = hyperspace({ count: level?.streaks ?? (rich ? 2200 : 1300), level: level?.id, srgb: !rich });
  outside.add(hyper.group);
  // the brighter sun, for the lens's glare (scene.js): as bright as it's drawn
  const glare = { at: suns[0].position, color: '#fff3dc', k: 1, size: 0.013 };

  // the cockpit, as it stands still
  let leverK = 0;
  const palmA = new THREE.Vector3();
  const palmB = new THREE.Vector3();
  // (your hands: where each closes on the yoke, and the right one's way to the levers)
  const grip = () => ({ at: new THREE.Vector3(), w: 1, grip: { axis: new THREE.Vector3(), back: new THREE.Vector3(), curl: 0 } });
  const onYoke = { left: grip(), right: grip() };
  const leftHand = onYoke.left;
  const rightHand = grip();
  let squeeze = 0;
  const jumpColor = new THREE.Color();
  const jumpBase = new THREE.Color(0x3b88ff);
  const jumpSnap = new THREE.Color(0x74b8ff);
  const glassLight = new THREE.Color();
  const blue = new THREE.Color(0.55, 0.75, 1.3);

  return {
    inside,
    outside,
    // the cabin rig's handles (cockpit/rigLights.js's bindRig): the flight turns and colours these
    rig: { key, practicals: [panelGlow, dome] },
    eye: EYE,
    // (the front port, on the canopy's axis: in flight the cabin is turned so the nose's mark is in it, scene.js's seatToe)
    sight: [0, AXIS_Y, Z1],
    rest: [-0.16, -0.05],
    range: [1.25, 0.42],
    hfov: 88,
    vmin: 56,
    vmax: 96,
    envIntensity: 0.6,
    flash: '#eef5ff',
    glance: -0.75, // over at Chewie
    rumble: 1,
    glare,
    triggers: ctl.triggers,
    // (out of Han's eyes, where he's sat: scene.js)
    ...(pilot ? { eyeAt: (out) => pilot.eyeAt(out) } : {}),
    resize(w, h, px) {
      hyper.resize(w, h, px);
      space.set({ px });
    },
    launch() {},
    update(dt, t, { launching, t: lt, throttle, fly = null }) {
      // (screens stay live and surge during hyperspace spool and jump)
      const screenT = launching ? t * (1 + throttle * 1.8) : t;
      for (const s of screens) s.tick(screenT);
      lights.tick(t);
      // the levers: your hand on them, then pushed home (../hands.js)
      const moves = falconHands(PLAN, lt, { launching });
      leverK += (moves.push - leverK) * Math.min(1, dt * 18);
      levers.forEach((l, i) => (l.rotation.x = 0.45 - leverK * (0.95 + i * 0.04)));
      // (Chewie in over them alongside you, and easing back right after pushing the levers)
      launch.k += ((launching ? smooth((lt + 200) / 550) * (1 - smooth((lt - 1050) / 500)) : 0) - launch.k) * Math.min(1, dt * 5);
      chewie?.update(dt);
      // flown from the seat (the map's): the yokes over with the turn and the roll, and back as the nose comes up
      const yoke = falconYoke(fly, { reduced });
      for (const y of ctl.turns) {
        y.rotation.z = yoke.over;
        y.position.z = y.userData.z + yoke.pull;
      }
      // you: both hands round the yoke's handles, closing harder with the boost
      // and easing now and then; the right off it to the levers and back, over
      // the console in an arc, turning palm down onto their knobs; leaning in
      // with it (none of the life with reduced motion)
      if (pilot) {
        squeeze += (yoke.squeeze - squeeze) * Math.min(1, dt * 5);
        const curl = reduced ? 0 : SQUEEZE * squeeze + EASE * Math.sin(t * 0.7);
        ctl.hold('left', onYoke.left);
        ctl.hold('right', onYoke.right);
        onYoke.left.grip.curl = curl;
        const k = moves.reach;
        knobAt(0, palmA);
        knobAt(1, palmB);
        palmA.add(palmB).multiplyScalar(0.5).add(PALM_LIFT);
        rightHand.at.lerpVectors(onYoke.right.at, palmA, k).y += 0.07 * Math.sin(Math.PI * k);
        rightHand.grip.axis.lerpVectors(onYoke.right.grip.axis, ON_KNOBS.axis, k).normalize();
        rightHand.grip.back.lerpVectors(onYoke.right.grip.back, ON_KNOBS.back, k).normalize();
        rightHand.grip.curl = curl * (1 - k) + ON_KNOBS.curl * k;
        pilot.set({ lean: reduced ? 0 : moves.lean, left: leftHand, right: rightHand });
        pilot.update(dt);
      }
      world.spin(dt);
      leverRing.material.opacity = launching ? Math.max(0, leverRing.material.opacity - dt * 3) : 0.18 + 0.14 * Math.sin(t * 2.4);

      // the jump: stars, the tunnel, its light on everything inside
      const tunnel = launching ? smooth((lt - SNAP) / 220) : 0;
      // the snap into the tunnel: a burst of light, gone in a moment
      const snap = launching ? Math.max(0, 1 - Math.abs(lt - SNAP - 60) / 180) : 0;
      const pre = 1 - tunnel;
      hyper.update(dt, t, { throttle: launching ? throttle : 0, tunnel, shown: 1 });
      space.set({ fade: 0.15 + 0.85 * pre });
      if (launching) dimWorld(pre);
      world.group.visible = pre > 0.01;
      for (const s of suns) s.material.opacity = pre;
      sunHalo.material.opacity = SUN_HALO * pre;
      glare.k = pre;
      const k = hyper.light(jumpColor, { throttle: launching ? throttle : 0, tunnel });
      const flicker = 0.84 + 0.16 * Math.sin(t * 11.3) * Math.cos(t * 6.7);
      jump.color.copy(jumpBase).lerp(jumpSnap, clamp01(snap * 0.9 + tunnel * 0.25));
      jump.intensity = (clamp01(k / 1.8) * 4.0 + snap * 1.2) * (k > 0 ? flicker : 1);
      jumpBounce.color.copy(jump.color);
      jumpBounce.intensity = jump.intensity * 0.55;
      if (rich) {
        key.shadow.autoUpdate = pre > 0.01;
        jump.shadow.autoUpdate = k > 0.01;
      }
      key.intensity = 2.4 * pre;
      dome.intensity = 1.6 * (0.22 + 0.78 * pre);
      glassLight.setRGB(1, 0.95, 0.88).lerp(blue, clamp01(tunnel + throttle * 0.3));
      glassM.userData.setLight?.(glassLight);
      panelGlow.intensity = 0.9 * (0.45 + 0.55 * pre) + (launching ? 0.6 * Math.sin(t * 40) * Math.min(1, throttle * 3) : 0);
    },
    dispose() {
      hyper.dispose?.();
      chewie?.dispose();
      pilot?.dispose();
      renderer.shadowMap.enabled = false;
      tex?.dispose();
      togGeo.dispose();
      ctl.dispose();
      chairs.dispose();
      trims.dispose();
    },
  };
}
