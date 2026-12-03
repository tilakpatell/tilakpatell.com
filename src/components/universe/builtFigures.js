// People built from shapes, for where there is no figure of their own (a
// model that won't load, a droid nobody modelled): a person of shaped parts
// (a body turned on a lathe, a vest that hangs open, a head a person's
// size, boots), Artoo, and the Empire's probe droid. Each walks by the
// ground it covers (lib/three/gait.js), never on the clock, and breathes
// while it stands. They are stand-ins: plain, but a figure and not a toy.
//
// buildFigure(spec, seed) → { model (feet on y = 0, facing +z, `tall` metres in map units),
//   bones (a person's groups, named as Meshy's bones are), hand, built: true, update(dt, move,
//   motion), dispose(), and the calls a rigged figure answers, which do nothing }
//   spec: { tall, src: { built: 'han' | 'luke' | 'chewie' | 'stormtrooper' | 'scout' |
//   'jackscrew' | 'artoo' | 'probe' } } (a look it doesn't know is Han's); seed: its clocks
//   (footFigures.js's `built` hands it each figure's own)
// BUILT_LOOKS: the people it knows how to dress

import * as THREE from 'three';
import { NO_CALLS } from '../../lib/three/figureCalls';
import { breathe, createGait, sway } from '../../lib/three/gait';
import { seeded } from '../../lib/seeded';
import { FOOT, METRE } from './foot';

// how each built person is dressed: Luke in his flight suit, Han in his
// shirt and vest, the Empire's troopers in white armour over black (a
// scout's mostly black), Jack's crew in flannel and jeans and a cap.
// harness: the vest cut short (a chest plate); closed: a helmet down over
// the face; gloves: the hands' colour; tall: boots to the knee; holster:
// one on the right thigh, in this colour; belt: its colour (the boots' with none)
const LOOKS = {
  luke: { suit: '#e8742a', top: '#e8742a', legs: '#e8742a', boots: '#2a2622', skin: '#f0c7a5', hair: '#e9edf2', helmet: true, vest: '#f2f2ee', harness: true },
  han: { suit: '#f3f1ea', top: '#f3f1ea', legs: '#1d2a44', boots: '#2b1d14', skin: '#e9be98', hair: '#5a3a22', helmet: false, vest: '#151515', tall: true, holster: '#3a2616' },
  chewie: { suit: '#6b4a2c', top: '#6b4a2c', legs: '#5d3f25', boots: '#5d3f25', skin: '#7a5633', hair: '#4a321c', helmet: false, vest: '#2b2118', harness: true, belt: '#2b2118' },
  stormtrooper: { suit: '#e9ebec', top: '#1c1d20', legs: '#e9ebec', boots: '#f1f2f3', skin: '#f1f2f3', gloves: '#1c1d20', hair: '#f4f5f6', helmet: true, closed: true, visor: '#101114', vest: '#f1f2f3', harness: true },
  scout: { suit: '#1c1d20', top: '#1c1d20', legs: '#1c1d20', boots: '#e9ebec', skin: '#f1f2f3', gloves: '#1c1d20', hair: '#f4f5f6', helmet: true, closed: true, visor: '#101114', vest: '#eceeef', harness: true },
  jackscrew: { suit: '#7a2a22', top: '#7a2a22', legs: '#3b4a63', boots: '#3a2b1c', skin: '#e2b48e', hair: '#3a2a1c', helmet: false, vest: '#5a1f1a', cap: '#2c2f33' },
};

const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0, ...extra });
// (a built figure has no clips to play or head to turn: its calls do nothing)
const UNPLAYED = { anim: null, play: NO_CALLS.play, stop: NO_CALLS.stop, base: NO_CALLS.base, look: NO_CALLS.look, react: NO_CALLS.react };
// how fast a built figure's going over the ground, in metres a second: its
// motion's (map units), else what `move` says of a run; + ahead, − back
const metresOf = (move, motion) => (motion ? Math.hypot(motion.speed ?? 0, motion.side ?? 0) * ((motion.speed ?? 0) < 0 ? -1 : 1) : move * FOOT.run) / METRE;

// Built from shapes, walking by the ground it covers (gait.js: the legs,
// Artoo's rock, never on the clock, so none marches on the spot or skates),
// breathing while it stands, each in its own time (its seed: its name and
// which it is)
export function buildFigure(spec, seed = 0) {
  const owned = [];
  const r = seeded(seed);
  const mat = (c, extra) => {
    const m = std(c, extra);
    owned.push(m);
    return m;
  };
  const geo = (g) => {
    owned.push(g);
    return g;
  };
  const model = new THREE.Group();
  const s = spec.tall * METRE; // everything below in shares of their height
  if (spec.src.built === 'probe') {
    // an Imperial probe droid: a black ball with a red eye, hanging over the
    // ground on its repulsors, a skirt of thin legs dangling under it
    const black = mat('#18191c', { roughness: 0.45, metalness: 0.4 });
    const grey = mat('#5b5f66', { roughness: 0.5, metalness: 0.5 });
    const body = new THREE.Group();
    const ball = new THREE.Mesh(geo(new THREE.SphereGeometry(0.17, 18, 14)), black);
    body.add(ball);
    const cap = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.06, 0.1, 0.08, 12)), grey);
    cap.position.y = 0.19;
    body.add(cap);
    for (let i = 0; i < 3; i++) {
      const eye = new THREE.Mesh(geo(new THREE.SphereGeometry(0.022, 8, 6)), mat('#111', { emissive: new THREE.Color('#ff2a1a'), emissiveIntensity: 2.5 }));
      const a = (i - 1) * 0.5;
      eye.position.set(Math.sin(a) * 0.16, 0.05, Math.cos(a) * 0.16);
      body.add(eye);
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const leg = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.008, 0.012, 0.42, 5)), grey);
      leg.position.set(Math.sin(a) * 0.09, -0.32, Math.cos(a) * 0.09);
      leg.rotation.set(Math.cos(a) * 0.18, 0, -Math.sin(a) * 0.18);
      body.add(leg);
    }
    body.position.y = 0.72;
    model.add(body);
    model.scale.setScalar(s / 0.95);
    let t = r() * 20; // (each one somewhere of its own in its drift)
    return {
      model,
      bones: {},
      hand: null,
      built: true,
      ...UNPLAYED,
      update(dt) {
        t += dt;
        body.position.y = 0.72 + Math.sin(t * 1.6) * 0.03; // (hanging, never still)
        body.rotation.y = Math.sin(t * 0.5) * 0.8;
      },
      dispose() {
        for (const o of owned) o.dispose();
      },
    };
  }
  if (spec.src.built === 'artoo') {
    // a white barrel with blue panels, a silver dome, a leg each side and a third under him
    const white = mat('#e9edf2');
    const blue = mat('#2f62c9');
    const silver = mat('#c9ced6', { metalness: 0.6, roughness: 0.35 });
    const body = new THREE.Group();
    const barrel = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.2, 0.19, 0.5, 20)), white);
    barrel.position.y = 0.55;
    body.add(barrel);
    for (const [a, h] of [
      [0, 0.12],
      [0.5, 0.2],
      [-0.6, 0.16],
    ]) {
      const p = new THREE.Mesh(geo(new THREE.BoxGeometry(0.08, h, 0.02)), blue);
      p.position.set(Math.sin(a) * 0.2, 0.55 + (h - 0.15) * 0.3, Math.cos(a) * 0.2);
      p.rotation.y = a;
      body.add(p);
    }
    const dome = new THREE.Mesh(geo(new THREE.SphereGeometry(0.2, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2)), silver);
    dome.position.y = 0.8;
    body.add(dome);
    const eye = new THREE.Mesh(geo(new THREE.SphereGeometry(0.035, 10, 8)), mat('#111', { emissive: new THREE.Color('#ff3030'), emissiveIntensity: 2 }));
    eye.position.set(0, 0.9, 0.17);
    body.add(eye);
    for (const x of [-0.24, 0.24]) {
      const leg = new THREE.Mesh(geo(new THREE.BoxGeometry(0.07, 0.62, 0.12)), white);
      leg.position.set(x, 0.38, -0.02);
      leg.rotation.x = 0.12;
      model.add(leg);
      const foot = new THREE.Mesh(geo(new THREE.BoxGeometry(0.1, 0.06, 0.2)), blue);
      foot.position.set(x, 0.03, 0.02);
      model.add(foot);
    }
    model.add(body);
    model.scale.setScalar(s / 0.98);
    let t = r() * 20;
    // (a rock from foot to foot every half metre he rolls)
    const gait = createGait({ stride: 0.5, cadence: [2, 4], seed });
    return {
      model,
      bones: {},
      hand: null,
      ...UNPLAYED,
      update(dt, move, motion) {
        t += dt;
        const g = gait.step(dt, metresOf(move, motion));
        body.rotation.z = Math.sin(g.phase) * 0.05 * g.amount; // he rocks as he rolls
        dome.rotation.y = Math.sin(t * 0.7) * 0.9;
      },
      dispose() {
        for (const o of owned) o.dispose();
      },
    };
  }
  // a person: legs, a body, arms that swing, a head; the groups named as
  // Meshy's bones are (Spine, Head, RightArm, RightForeArm, RightHand…) so
  // gunplay.js poses them the same way
  const look = LOOKS[spec.src.built] ?? LOOKS.han;
  const limb = (r, l, m) => {
    const g = geo(new THREE.CapsuleGeometry(r, l, 4, 10));
    g.translate(0, -l / 2 - r * 0.5, 0); // hangs from its joint
    return new THREE.Mesh(g, m);
  };
  const legs = [];
  for (const x of [-0.075, 0.075]) {
    const hip = new THREE.Group();
    hip.position.set(x, 0.52, 0);
    const thigh = limb(0.055, 0.2, mat(look.legs));
    hip.add(thigh);
    const knee = new THREE.Group();
    knee.position.y = -0.26;
    const shin = limb(0.048, 0.2, mat(look.tall ? look.boots : look.legs));
    knee.add(shin);
    // (a foot with a toe and a heel, not a block)
    const boot = new THREE.Mesh(geo(new THREE.CapsuleGeometry(0.042, 0.1, 4, 10)), mat(look.boots));
    boot.rotation.x = Math.PI / 2;
    boot.scale.set(1.05, 1, 0.8);
    boot.position.set(0, -0.238, 0.035);
    knee.add(boot);
    hip.add(knee);
    if (look.holster && x < 0) {
      const holster = new THREE.Mesh(geo(new THREE.BoxGeometry(0.03, 0.11, 0.06)), mat(look.holster));
      holster.position.set(-0.062, -0.12, 0.005);
      hip.add(holster);
    }
    model.add(hip);
    legs.push({ hip, knee });
  }
  // the upper body turns at the waist
  const WAIST = 0.58;
  const spine = new THREE.Group();
  spine.name = 'Spine';
  spine.position.y = WAIST;
  model.add(spine);
  // (turned on a lathe: shoulders, a chest and a waist, where a capsule was a barrel; [radius, height] about its middle)
  const turned = (pts, from = 0, round = Math.PI * 2) => geo(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 20, from, round));
  const torso = new THREE.Mesh(turned([[0, -0.2], [0.1, -0.19], [0.112, -0.14], [0.106, -0.07], [0.124, 0.04], [0.142, 0.13], [0.132, 0.175], [0.07, 0.2], [0, 0.205]]), mat(look.top));
  torso.position.y = 0.72 - WAIST;
  torso.scale.set(1, 1, 0.7);
  spine.add(torso);
  // a vest hangs open down the front; a harness (Luke's, a trooper's chest plate) goes all the way round, cut short
  const OPEN = look.harness ? 0 : 0.95;
  const vest = new THREE.Mesh(turned([[0.118, -0.13], [0.114, -0.07], [0.132, 0.04], [0.15, 0.13], [0.14, 0.178], [0.085, 0.2]], OPEN / 2, Math.PI * 2 - OPEN), mat(look.vest, { side: THREE.DoubleSide }));
  vest.position.y = 0.72 - WAIST;
  vest.scale.set(1, 1, 0.72);
  if (look.harness) vest.scale.set(1.01, 0.62, 0.73);
  if (look.harness) vest.position.y += 0.062;
  spine.add(vest);
  const belt = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.116, 0.118, 0.032, 18)), mat(look.belt ?? look.boots));
  belt.position.y = 0.565 - WAIST;
  belt.scale.set(1, 1, 0.72);
  spine.add(belt);
  const neck = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.036, 0.042, 0.07, 10)), mat(look.closed ? look.top : look.skin));
  neck.position.y = 0.945 - WAIST;
  spine.add(neck);
  // (the head a person's share of their height, the top of it where it was)
  const HEAD = 0.86;
  const headG = new THREE.Group();
  headG.name = 'Head';
  headG.position.y = 1.005 - WAIST;
  headG.scale.setScalar(HEAD);
  spine.add(headG);
  const head = new THREE.Mesh(geo(new THREE.SphereGeometry(0.095, 16, 12)), mat(look.closed ? look.hair : look.skin));
  head.scale.set(0.92, 1.06, 1);
  headG.add(head);
  const hair = new THREE.Mesh(geo(new THREE.SphereGeometry(look.helmet ? 0.112 : 0.1, 16, 10, 0, Math.PI * 2, 0, look.helmet ? Math.PI * 0.62 : Math.PI * 0.45)), mat(look.hair, look.helmet ? { roughness: 0.4 } : {}));
  hair.position.set(0, 0.01, look.helmet ? 0 : -0.012);
  headG.add(hair);
  if (!look.helmet) {
    // (down the back of the head to the collar, and round to the ears)
    const back = new THREE.Mesh(geo(new THREE.SphereGeometry(0.101, 14, 8, Math.PI * 0.55, Math.PI * 0.9, Math.PI * 0.3, Math.PI * 0.42)), hair.material);
    back.rotation.y = Math.PI / 2;
    back.position.set(0, -0.004, -0.008);
    headG.add(back);
  }
  if (look.helmet) {
    const visor = new THREE.Mesh(geo(new THREE.BoxGeometry(0.15, 0.035, 0.03)), mat(look.visor ?? '#2a3340', { roughness: 0.2, metalness: 0.5 }));
    visor.position.set(0, 0.06, 0.1);
    headG.add(visor);
    // a trooper's helmet comes down over the face, with its jaw and its vents
    if (look.closed) {
      const jaw = new THREE.Mesh(geo(new THREE.BoxGeometry(0.15, 0.07, 0.07)), mat(look.hair, { roughness: 0.4 }));
      jaw.position.set(0, -0.045, 0.07);
      headG.add(jaw);
      const grille = new THREE.Mesh(geo(new THREE.BoxGeometry(0.07, 0.025, 0.012)), mat('#1a1b1e'));
      grille.position.set(0, -0.05, 0.108);
      headG.add(grille);
    }
  }
  // a cap (Jack's crew)
  if (look.cap) {
    const cap = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.1, 0.104, 0.05, 14)), mat(look.cap));
    cap.position.set(0, 0.07, 0);
    headG.add(cap);
    const peak = new THREE.Mesh(geo(new THREE.BoxGeometry(0.15, 0.012, 0.08)), mat(look.cap));
    peak.position.set(0, 0.05, 0.1);
    headG.add(peak);
  }
  const arms = [];
  for (const [x, side] of [
    [-0.165, 'Right'], // (facing +z, the figure's right is −x)
    [0.165, 'Left'],
  ]) {
    const shoulder = new THREE.Group();
    shoulder.name = `${side}Arm`;
    shoulder.position.set(x, 0.9 - WAIST, 0);
    const sleeve = mat(look.suit);
    shoulder.add(limb(0.042, 0.17, sleeve));
    const cap = new THREE.Mesh(geo(new THREE.SphereGeometry(0.047, 12, 8)), sleeve);
    cap.position.x = -Math.sign(x) * 0.012;
    shoulder.add(cap);
    const elbow = new THREE.Group();
    elbow.name = `${side}ForeArm`;
    elbow.position.y = -0.23;
    elbow.add(limb(0.038, 0.15, mat(look.suit)));
    const wrist = new THREE.Group();
    wrist.name = `${side}Hand`;
    wrist.position.y = -0.19;
    const hand = new THREE.Mesh(geo(new THREE.SphereGeometry(0.036, 10, 8)), mat(look.gloves ?? look.skin));
    hand.scale.set(0.72, 1.2, 1);
    hand.position.y = -0.034;
    wrist.add(hand);
    elbow.add(wrist);
    shoulder.add(elbow);
    spine.add(shoulder);
    arms.push({ shoulder, elbow, wrist, hand });
  }
  model.scale.setScalar(s / 1.1);
  const bones = { Hips: model, Spine: spine, Head: headG, RightArm: arms[0].shoulder, RightForeArm: arms[0].elbow, RightHand: arms[0].wrist, LeftArm: arms[1].shoulder, LeftForeArm: arms[1].elbow, LeftHand: arms[1].wrist };
  // A stride of three quarters its height, its legs swung just far enough
  // that the foot that's down goes back under it as fast as it goes over
  // the ground (a leg `leg` metres long swung ±amp covers 2·leg·sin(amp) a
  // step, two steps a stride), so its feet never skate
  const leg = (0.52 / 1.1) * spec.tall;
  const stride = 0.75 * spec.tall;
  const amp = Math.asin(Math.min(0.9, stride / (4 * leg)));
  const gait = createGait({ stride, cadence: [1.4, 2.4], seed });
  let t = r() * 20;
  return {
    model,
    bones,
    built: true,
    ...UNPLAYED,
    // the right hand
    hand: arms[0].hand,
    update(dt, move, motion) {
      t += dt;
      const g = gait.step(dt, metresOf(move, motion));
      const swing = Math.sin(g.phase) * amp * g.amount;
      const bend = 0.5 + 0.4 * g.run;
      // (every turn set whole, each frame: gunplay.js and locomotion.js turn
      // these groups too, and a turn left over would add up)
      legs[0].hip.rotation.set(swing, 0, 0);
      legs[1].hip.rotation.set(-swing, 0, 0);
      legs[0].knee.rotation.set(Math.max(0, -Math.sin(g.phase + 0.6)) * bend * g.amount, 0, 0);
      legs[1].knee.rotation.set(Math.max(0, Math.sin(g.phase + 0.6)) * bend * g.amount, 0, 0);
      spine.rotation.set(0, 0, 0);
      headG.rotation.set(0, 0, 0);
      // the arms swing against the legs (gunplay.js brings the gun arm up over this)
      arms[0].shoulder.rotation.set(-swing * 0.8, 0, 0);
      arms[1].shoulder.rotation.set(swing * 0.8, 0, 0);
      arms[0].elbow.rotation.set(-0.25, 0, 0);
      arms[1].elbow.rotation.set(-0.25, 0, 0);
      arms[0].wrist.rotation.set(0, 0, 0);
      arms[1].wrist.rotation.set(0, 0, 0);
      // up over each foot as it walks; a breath as it stands
      torso.position.y = 0.72 - WAIST + sway(g.phase, g.amount).bob * 0.012 + breathe(t, seed) * 0.004 * (1 - g.amount);
    },
    dispose() {
      for (const o of owned) o.dispose();
    },
  };
}

export const BUILT_LOOKS = Object.freeze(Object.keys(LOOKS));
