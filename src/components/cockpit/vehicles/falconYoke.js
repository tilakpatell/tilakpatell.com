// The Falcon's controls, the things within an arm of the pilot (./falcon.js
// puts them in): the two yokes and the hyperdrive levers between the seats.
// Round where they're round, their edges creased, worn where they're held
// (the grips' rubber rubbed lighter where the fingers close, the levers'
// chrome brushed dull at the knob), the yokes' buttons under guards. Each
// yoke's bar and handles turn on a pivot at its column's end, as you fly,
// and the hands follow the handles exactly: `hold` says where each hand
// closes and how it's turned (./pilot.js's grip). What doesn't move is
// merged a material at a time.
//
//   controls({ mats, sx, z, chewZ, lever }) → { group, turns, hold(side, out),
//     levers, knobAt(i, out), triggers, ring, dispose }
//   mats: { trim, black, chrome, rubber, red, slot, pedestal, top }; sx: the
//   yokes' x (yours first); z: your yoke's handles, chewZ his; lever: the
//   levers' z

import * as THREE from 'three';
import { painted, tubeAlong } from '../kit';
import { creasedBox, lathe, merged, placed } from './falconParts';
import { grain } from '../../../lib/three/grain';
import { scanned } from '../parts';

// a grip in the yoke's own space: where the handle stands on the bar, the
// way it leans (in at the top and a little forward, as fists held out do),
// and the way back from it to the wrist
const BASE = 0.138;
const LEAN = new THREE.Vector3(0.2, 1, 0.3).normalize();
const BACK = new THREE.Vector3(-0.3, -0.45, 0.84).normalize();
const GRIP_MID = 0.058; // up the handle to the middle of the fingers
// the grip's turned profile ([r, y]: a flared foot, four finger ridges, a flange and a cap)
const GRIP = [
  [0, 0],
  [0.017, 0],
  [0.0215, 0.004],
  [0.0222, 0.012],
  ...[0.025, 0.046, 0.067, 0.088].flatMap((y) => [
    [0.0218, y - 0.0105],
    [0.0202, y],
  ]),
  [0.0218, 0.0985],
  [0.022, 0.104],
  [0.0238, 0.107],
  [0.0238, 0.113],
  [0.019, 0.117],
  [0, 0.117],
];
const KNOB = [
  [0, 0],
  [0.0075, 0],
  [0.0102, 0.006],
  [0.0118, 0.016],
  [0.0122, 0.026],
  [0.0108, 0.032],
  [0.006, 0.0365],
  [0, 0.0372],
];

// the grips' rubber, rubbed lighter in a band where the fingers close round it
function gripMap() {
  return painted(128, 128, (g, W, H) => {
    g.fillStyle = '#2a2622';
    g.fillRect(0, 0, W, H);
    const band = g.createLinearGradient(0, 0, 0, H);
    band.addColorStop(0.1, 'rgba(120,110,98,0)');
    band.addColorStop(0.35, 'rgba(120,110,98,0.38)');
    band.addColorStop(0.75, 'rgba(120,110,98,0.32)');
    band.addColorStop(0.9, 'rgba(120,110,98,0)');
    g.fillStyle = band;
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '160,150,140'},${0.05 + Math.random() * 0.08})`;
      g.fillRect(Math.random() * W, Math.random() * H, 1, 1 + Math.random() * 3);
    }
  });
}

export function controls({ mats, sx = [-0.42, 0.42], z = -0.24, chewZ = -0.48, lever = -0.3, level = 'high' }) {
  const group = new THREE.Group();
  const still = { trim: [], chrome: [], rubber: [], black: [], slot: [], pedestal: [] };
  const gripTex = gripMap();
  const gripMat = grain(new THREE.MeshStandardMaterial({ map: gripTex, roughness: 0.86, metalness: 0 }), 'plaster', { repeat: 6, strength: 0.7 });
  const worn = grain(new THREE.MeshStandardMaterial({ color: 0xa9abae, roughness: 0.48, metalness: 1 }), 'metal', { repeat: 6, strength: 0.5 });
  scanned(worn, 'brushed-steel', { level, repeat: 2 })
    .then((m) => m.color.set(0xbec2c8))
    .catch(() => {});

  // ── the yokes ──
  const turns = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (const [k, x] of sx.entries()) {
    const zEnd = (k === 0 ? z : chewZ) - 0.02;
    // the column out of the console, a boot where it goes in, a sleeve at the yoke
    still.trim.push(tubeAlong([[x, 0.84, -0.6], [x, 0.852, zEnd]], 0.017, { segs: 2, radial: 16 }));
    still.trim.push(placed(new THREE.CylinderGeometry(0.046, 0.05, 0.016, 20), [x, 0.84, -0.598], new THREE.Euler(Math.PI / 2, 0, 0)));
    const boot = [];
    for (let i = 0; i <= 12; i++) boot.push([0.025 + 0.006 * (i % 2 ? 1 : 0) + 0.006 * (1 - i / 12), (i / 12) * 0.075]);
    still.rubber.push(placed(lathe([[0, 0], ...boot, [0, 0.075]], 18), [x, 0.84, -0.592], new THREE.Euler(Math.PI / 2, 0, 0)));
    for (const along of [0.62, 0.88]) {
      const zz = -0.6 + (zEnd + 0.6) * along;
      still.chrome.push(placed(new THREE.TorusGeometry(0.0182, 0.0032, 6, 18), [x, 0.84 + 0.012 * along, zz]));
    }
    const turn = new THREE.Group();
    turn.position.set(x, 0.855, zEnd);
    turn.userData.z = zEnd;
    // the hub and the bar, one part: the bar dipping under the hub and up to the handles
    const hub = [creasedBox(0.086, 0.064, 0.058, 0.008), placed(creasedBox(0.062, 0.046, 0.01, 0.003), [0, 0.002, 0.031])];
    for (const [bx, by] of [
      [-0.024, -0.016],
      [0.024, -0.016],
      [-0.024, 0.02],
      [0.024, 0.02],
    ])
      hub.push(placed(new THREE.CylinderGeometry(0.0034, 0.0034, 0.004, 6), [bx, by + 0.002, 0.037], new THREE.Euler(Math.PI / 2, 0, 0)));
    const bar = tubeAlong(
      [
        [-BASE, 0.034, 0.014],
        [-BASE + 0.01, 0.004, 0.008],
        [-0.085, -0.017, 0],
        [0.085, -0.017, 0],
        [BASE - 0.01, 0.004, 0.008],
        [BASE, 0.034, 0.014],
      ],
      0.0125,
      { segs: 48, radial: 16 },
    );
    turn.add(new THREE.Mesh(merged([...hub, bar]), mats.black));
    // each handle on the bar's end, leaning in; a red button in a bezel on top, a guard round its outer side
    const grips = [];
    const caps = [];
    const buttons = [];
    for (const side of [-1, 1]) {
      const lean = LEAN.clone().setX(-side * LEAN.x);
      const q = new THREE.Quaternion().setFromUnitVectors(up, lean);
      const base = new THREE.Vector3(side * BASE, 0.03, 0.014);
      grips.push(placed(lathe(GRIP, 20), base, q));
      const top = base.clone().addScaledVector(lean, 0.117);
      caps.push(placed(new THREE.TorusGeometry(0.0115, 0.0026, 6, 16).rotateX(Math.PI / 2), top, q));
      const guard = new THREE.CylinderGeometry(0.0168, 0.0168, 0.011, 12, 1, true, side < 0 ? Math.PI : 0, Math.PI).translate(0, 0.004, 0);
      caps.push(placed(guard, top, q));
      buttons.push(placed(new THREE.CylinderGeometry(0.0078, 0.0082, 0.009, 14).translate(0, 0.002, 0), top, q));
    }
    turn.add(new THREE.Mesh(merged(grips), gripMat), new THREE.Mesh(merged(caps), worn), new THREE.Mesh(merged(buttons), mats.red));
    group.add(turn);
    turns.push(turn);
  }
  // where a hand closes on your yoke, wherever it's turned to (./pilot.js's grip):
  // `out` is { at, grip: { axis, back, curl } }, its vectors set in place
  const local = {
    left: { at: new THREE.Vector3(-BASE, 0.03, 0.014).addScaledVector(LEAN.clone().setX(LEAN.x), GRIP_MID), axis: LEAN.clone().setX(LEAN.x).negate(), back: BACK.clone() },
    right: { at: new THREE.Vector3(BASE, 0.03, 0.014).addScaledVector(LEAN.clone().setX(-LEAN.x), GRIP_MID), axis: LEAN.clone().setX(-LEAN.x).negate(), back: BACK.clone().setX(-BACK.x) },
  };
  const turnQ = new THREE.Quaternion();
  const hold = (side, out) => {
    const t = turns[0];
    t.updateMatrix();
    turnQ.setFromRotationMatrix(t.matrix);
    const l = local[side];
    out.at.copy(l.at).applyMatrix4(t.matrix);
    out.grip.axis.copy(l.axis).applyQuaternion(turnQ);
    out.grip.back.copy(l.back).applyQuaternion(turnQ);
    return out;
  };

  // ── the hyperdrive levers, between the seats ──
  // (a pedestal of inset plates, a gate on its top with a slot for each, a rail round the front)
  still.pedestal.push(placed(creasedBox(0.22, 0.86, 0.3, 0.022), [0, 0.43, lever]));
  for (const s of [-1, 1]) {
    still.pedestal.push(placed(creasedBox(0.006, 0.5, 0.22, 0.002), [s * 0.111, 0.42, lever]));
    for (let i = 0; i < 5; i++) still.slot.push(placed(new THREE.BoxGeometry(0.004, 0.012, 0.15), [s * 0.1135, 0.16 + i * 0.022, lever]));
  }
  still.pedestal.push(placed(creasedBox(0.18, 0.12, 0.006, 0.002), [0, 0.12, lever + 0.151]));
  const tilt = new THREE.Euler(0.3, 0, 0);
  still.trim.push(placed(creasedBox(0.2, 0.012, 0.27, 0.004), [0, 0.866, lever], tilt));
  const levers = [];
  const leverHit = [];
  const knobGeo = lathe(KNOB, 16);
  const armGeo = lathe(
    [
      [0, 0],
      [0.0085, 0],
      [0.0085, 0.012],
      [0.0062, 0.016],
      [0.0052, 0.13],
      [0.0046, 0.145],
      [0, 0.146],
    ],
    12,
  );
  for (let i = 0; i < 3; i++) {
    const x = -0.045 + i * 0.045;
    still.slot.push(placed(new THREE.BoxGeometry(0.013, 0.006, 0.13), new THREE.Vector3(x, 0.872, lever), tilt));
    still.trim.push(placed(new THREE.CylinderGeometry(0.009, 0.009, 0.026, 12).rotateZ(Math.PI / 2), [x, 0.862, lever]));
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.86, lever);
    const arm = new THREE.Mesh(armGeo, worn);
    const knob = new THREE.Mesh(knobGeo, i === 1 ? mats.red : mats.black);
    knob.position.y = 0.142;
    pivot.add(arm, knob);
    pivot.rotation.x = 0.45; // pulled back, towards you
    group.add(pivot);
    levers.push(pivot);
    leverHit.push(knob, arm);
  }
  const rail = [
    [-0.085, 0.874, lever + 0.11],
    [-0.085, 0.93, lever + 0.05],
    [-0.085, 0.95, lever - 0.04],
    [-0.06, 0.95, lever - 0.1],
    [0.06, 0.95, lever - 0.1],
    [0.085, 0.95, lever - 0.04],
    [0.085, 0.93, lever + 0.05],
    [0.085, 0.874, lever + 0.11],
  ];
  still.chrome.push(tubeAlong(rail, 0.0055, { segs: 40, radial: 10 }));
  // a lever's knob, where it is now (its pivot's turn this frame)
  const knobAt = (i, out) => {
    levers[i].updateWorldMatrix(true, false);
    return out.set(0, 0.16, 0).applyMatrix4(levers[i].matrixWorld);
  };
  // an easy thing to hit: a box round all three
  const hitBox = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, 0.24), new THREE.MeshBasicMaterial({ visible: false }));
  hitBox.position.set(0, 0.97, lever + 0.06);
  group.add(hitBox);
  // a ring of light round their base, so the eye finds them
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.08, 0.084, 48), new THREE.MeshBasicMaterial({ color: '#ffb35c', toneMapped: false, transparent: true, opacity: 0.6, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2 + 0.3;
  ring.position.set(0, 0.874, lever);
  ring.scale.set(1.25, 1.6, 1);
  group.add(ring);

  // what stands still, one draw a material
  const matOf = { trim: mats.trim, chrome: worn, rubber: mats.rubber, black: mats.black, slot: mats.slot, pedestal: mats.pedestal };
  for (const [k, parts] of Object.entries(still)) if (parts.length) group.add(new THREE.Mesh(merged(parts), matOf[k]));

  return {
    group,
    turns,
    hold,
    levers,
    knobAt,
    triggers: [hitBox, ...leverHit],
    ring,
    dispose() {
      gripMat.dispose();
      worn.dispose();
    },
  };
}
