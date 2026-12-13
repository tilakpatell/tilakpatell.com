// The rave at the party at Granby Ct, on the music's clock (./beatclock.js):
// His name IN THE HOUSE in neon over his throne (./names.js's `neon`, else
// his title), slammed on at each drop;
// moving heads round the dance floor that never drift, they snap to a new
// look on every beat, a new pattern every bar and a new colour with it,
// pulling into one cone over the throne through a build and going wild on the
// drop, each throwing a pool of its colour on the grass round its case; lasers fanning from the temple tower and the stage, flicking on the
// beat; gulal cannons (pink, saffron, green clouds of colour powder) and
// flame jets on the drop, chakri spinning in sparks at the floor's corners;
// a strobe through the last bar of a build (none under reduced motion).
// The patterns themselves are ./raveplan.js's (pure, tested).
//
// buildRave(kit, scene, { detail, fx, fire, light, time }) → { sign, update(dt, t, beat, calm), dispose }
//   `fx(spec)` adds a spark system to heroset's pool, `fire(what)` sets off heroset's
//   own (confetti, glitter, boom), `light(id, want)` asks for heroset's one
//   light for the party's moments (./fxlight.js) for the flames and the
//   strobe, which have no light of their own, `time` the beams' shared clock

import * as THREE from 'three';
import { glowMap } from '../../lib/three/glowMaps';
import { neonSign } from './herokit';
import { beamGeometry, beamMaterial, movingHeads } from './herobeams';
import { THRONE } from './partywalk';
import { HEADS, LASERS, aimFor, colourFor, lasersFor, patternFor } from './raveplan';
import { nameOf, upper } from './names';

const GULAL = [
  [0xff2f9a, 0xff6ac0],
  [0xff8a12, 0xffc040],
  [0x22d36a, 0x7aff9a],
  [0xffd21e, 0xfff07a],
  [0x9a3dff, 0xc89aff],
  [0xff2a3a, 0xff7a6a],
];

export function buildRave(kit, scene, { detail = 'high', fx, fire, light = () => {}, time }) {
  const low = detail === 'low';
  const n = (k) => Math.round(2 * k * (low ? 0.35 : detail === 'mid' ? 0.65 : 1));

  // the moving heads, on road cases round the floor, pointing at the sky
  const caseMat = kit.mat('roadCase', { color: 0x15161a, roughness: 0.6, metalness: 0.3 });
  // (one instanced rig, a draw a part: each beam's colour and level its instance's tint)
  const heads = (low ? HEADS.filter((_, i) => i % 2 === 0) : HEADS).map((h) => {
    kit.add('box', caseMat, { p: [h.x, h.y / 2, h.z], s: [0.8, h.y, 0.7] });
    return { ...h, az: 0, tilt: 0.3 };
  });
  const rig = movingHeads(kit, scene, heads.map((h) => ({ at: [h.x, h.y, h.z], hex: 0xffffff })), { time, len: 55, strength: 0.65 }); // (at 1, up close a beam on the drop was a white wedge)
  const tint = new THREE.Color();
  // (and the colour each throws on the lawn round its case: a soft pool, the head's own colour and
  // level, leaning the way it leans. Light that glows, not a light: one draw for them all, and the
  // venue's lights stay as many as they were built)
  const poolMat = kit.keep(new THREE.MeshBasicMaterial({ map: kit.keep(glowMap()), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }));
  const pools = new THREE.InstancedMesh(kit.keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), poolMat, heads.length);
  pools.frustumCulled = false;
  pools.renderOrder = -1; // (on the grass before what stands on it)
  for (let i = 0; i < heads.length; i++) pools.setColorAt(i, tint.setScalar(0));
  scene.add(pools);
  const poolAt = new THREE.Matrix4();

  // the lasers: fans of hair-thin beams from the temple tower's top and the stage
  // (50 m: past that a laser was a hard line to the frame's edge, and the haze has most of it by then)
  const laserGeo = beamGeometry(kit, 0.008, 0.06, LASER_LEN);
  // (every beam of every laser one instanced draw: its aim its instance's, its colour its tint; off, it's
  // shrunk to nothing)
  const perLaser = low ? 4 : 8;
  const laserMat = beamMaterial(kit, 0xffffff, 1.2, LASER_LEN, time);
  const laserRig = new THREE.InstancedMesh(laserGeo, laserMat, LASERS.length * perLaser);
  laserRig.frustumCulled = false; // (its bounds are the beams', and they swing)
  for (let k = 0; k < laserRig.count; k++) {
    laserRig.setMatrixAt(k, OFF);
    laserRig.setColorAt(k, tint.set(0x000000));
  }
  scene.add(laserRig);
  const lasers = LASERS.map((L) => {
    const box = kit.mat('laserBox', { color: 0x0d0d10, roughness: 0.5, metalness: 0.4 });
    kit.add('box', box, { p: L.at, s: [0.5, 0.3, 0.5] });
    return { ...L, from: new THREE.Vector3(...L.at) };
  });

  // his name IN THE HOUSE, on a truss over the tower
  const { tower } = THRONE;
  const top = tower.h + 7; // (over the mirror balls' ring, clear of it from the lawn)
  const sign = neonSign(
    kit,
    [
      { text: upper('neon', nameOf('king')), color: '#ffd23a', size: 170 },
      { text: 'IN THE HOUSE', color: '#ff2fa0', size: 150 },
    ],
    { w: 13, h: 4.2, frame: '#2fd0ff', k: 2.8 },
  );
  sign.position.set(THRONE.x, top, tower.z - 0.4);
  scene.add(sign);
  const truss = kit.mat('raveTruss', { color: 0x9aa0aa, metalness: 0.8, roughness: 0.35 });
  for (const s of [-1, 1]) kit.add('box', truss, { p: [THRONE.x + s * 6.8, top / 2, tower.z - 0.6], s: [0.3, top + 2.1, 0.3] });
  kit.add('box', truss, { p: [THRONE.x, top + 2.25, tower.z - 0.6], s: [13.9, 0.3, 0.3] });

  // gulal cannons round the floor: clouds of colour powder, each its own two colours
  const gulalAt = [
    [-9.6, 0.5, 0.5],
    [9.6, 0.5, 0.5],
    [-10.2, 0.5, 8],
    [10.2, 0.5, 8],
    [-9.6, 0.5, 15.8],
    [9.6, 0.5, 15.8],
  ];
  const gulal = gulalAt.map(([x, y, z], k) => {
    kit.add('cyl', kit.mat('gulalCannon', { color: 0x2a2a30, metalness: 0.7, roughness: 0.3 }), { p: [x, 0.35, z], s: [0.5, 0.7, 0.5] });
    return fx({ count: n(260), kind: 'burst', shape: 'glow', size: 1.05, from: () => [x, y + 0.5, z], color: (i) => GULAL[k][i % 2], dir: [-x * 0.05, 1.2, (8 - z) * 0.05], additive: false, rate: 9, life: 4.5, glow: 0.7, seed: 60 + k });
  });

  // flame jets along the front of the floor and the stage's edge
  const flameAt = [
    [-8, 0.2, 17.2],
    [-4.6, 0.2, 17.2],
    [4.6, 0.2, 17.2],
    [8, 0.2, 17.2],
    [-17.6, 1.5, 0],
    [-17.6, 1.5, 4],
    [-17.6, 1.5, 12],
    [-17.6, 1.5, 16],
  ];
  for (const [x, , z] of flameAt) kit.add('cyl', kit.mat('flameJet', { color: 0x30302e, metalness: 0.8, roughness: 0.3 }), { p: [x, 0.25, z], s: [0.36, 0.5, 0.36] });
  const flames = fx({ count: n(flameAt.length * 70), kind: 'fountain', shape: 'glow', size: 1.1, from: (i) => flameAt[i % flameAt.length], color: (i) => (i % 3 ? 0xff5a12 : 0xffc23a), additive: true, life: 0.75, rate: 9, glow: 0, seed: 70 });
  const flameLight = { intensity: 0, hex: 0xff7a20, at: [0, 2.5, 17], distance: 30, decay: 2 };

  // chakri: spinning wheels of sparks at the floor's corners, through a drop
  const chakriAt = [
    [-9, 0.15, 0],
    [9, 0.15, 0],
    [-9, 0.15, 16],
    [9, 0.15, 16],
  ];
  const chakri = fx({ count: n(4 * 90), kind: 'fountain', shape: 'sparkle', size: 0.22, from: (i) => chakriAt[i % 4], color: (i) => (i % 2 ? 0xffe27a : 0xff9a2a), additive: true, life: 0.5, rate: 4, glow: 0, seed: 71 });

  // the strobe, and the light of the drop
  const strobe = { intensity: 0, hex: 0xffffff, at: [0, 9, 8], distance: 45, decay: 2 };

  let lastBeat = -1;
  let lastBar = -1;
  let slam = 1;
  const colour = new THREE.Color();
  return {
    sign,
    dispose: () => {
      rig.dispose();
      laserRig.dispose();
      pools.removeFromParent();
      pools.dispose();
    },
    update(dt, t, beat, calm = false) {
      if (!beat) return;
      const beatN = Math.floor(beat.beat);
      const newBeat = beatN !== lastBeat;
      const newBar = beat.bar !== lastBar;
      lastBeat = beatN;
      lastBar = beat.bar;
      const { section, u, hit } = beat;

      // the heads: a new look every beat (every half beat late in a build), snapped to fast
      const pat = patternFor(beat);
      const half = section === 'build' && u > 0.5 ? Math.floor(beat.beat * 2) : beatN;
      heads.forEach((h, i) => {
        const [az, tilt, on] = aimFor(pat, h, i, half, beat);
        const k = 1 - Math.exp(-dt * (section === 'break' ? 3 : section === 'drop' ? 26 : 16));
        h.az += Math.atan2(Math.sin(az - h.az), Math.cos(az - h.az)) * k;
        h.tilt += (tilt - h.tilt) * k;
        rig.aim(i, h.az, h.tilt);
        const level = section === 'break' ? 0.35 : section === 'drop' ? 0.75 + hit * 0.6 : 0.6 + hit * 0.3;
        rig.beams.setColorAt(i, tint.setHex(colourFor(beat, i)).multiplyScalar(on ? level : 0.05));
        pools.setColorAt(i, tint.multiplyScalar(POOL_K));
        const lean = Math.sin(h.tilt) * POOL_LEAN;
        pools.setMatrixAt(i, poolAt.makeScale(POOL_M, 1, POOL_M).setPosition(h.x + Math.sin(h.az) * lean, 0.09, h.z + Math.cos(h.az) * lean));
      });
      if (rig.beams.instanceColor) rig.beams.instanceColor.needsUpdate = true;
      pools.instanceMatrix.needsUpdate = true;
      if (pools.instanceColor) pools.instanceColor.needsUpdate = true;

      // the lasers: on in the groove and the drop, scanning; a flicker through the build's end; off in a break
      lasers.forEach((L, li) => {
        const set = lasersFor(beat, L, li, t);
        const on = set.on && !(calm && set.flicker);
        for (let i = 0; i < perLaser; i++) {
          const k = li * perLaser + i;
          if (!on) {
            laserRig.setMatrixAt(k, OFF);
            continue;
          }
          const d = set.dirs[i % set.dirs.length];
          laserRig.setMatrixAt(k, place.compose(L.from, turn.setFromUnitVectors(DOWN, AIM.set(d.x, d.y, d.z)), ONE));
          laserRig.setColorAt(k, tint.setHex(set.hex[i % set.hex.length]));
        }
      });
      laserMat.uniforms.strength.value = 0.9 + hit * 0.8; // (a flick on the beat, not a white line burnt across the frame)
      laserRig.instanceMatrix.needsUpdate = true;
      if (laserRig.instanceColor) laserRig.instanceColor.needsUpdate = true;

      // the sign: dim in the groove, flickering faster through a build, slammed on at the drop
      if (beat.drop && newBar) slam = 0;
      slam = Math.min(1, slam + dt * 3);
      const pop = 1 + (1 - slam) * 0.6;
      sign.scale.setScalar(pop);
      let glow = section === 'drop' ? 1.8 + hit * 1.6 : section === 'build' ? (Math.sin(t * (6 + u * 40)) > 0 ? 1.6 : 0.2) : section === 'break' ? 0.5 : 1 + hit * 0.6;
      if (calm && section === 'build') glow = 1 + u;
      sign.material.color.copy(colour.setScalar(glow));

      // the drop: everything at once on its first beat, gulal and confetti again every
      // fourth bar of it, and poppers and glitter on every bar between
      if (section === 'drop' && newBar && u < 0.97) {
        const big = beat.drop || beat.bar % 4 === 0;
        if (big) gulal.forEach((g, k) => (beat.drop || (k + beat.bar) % 2 === 0) && g.fire(t + (beat.drop ? 0 : k * 0.08)));
        if (beat.drop) fire('boom');
        if (big) fire('confetti');
        fire(beat.bar % 2 ? 'poppers' : 'glitter');
      }
      // (and poppers on the groove's every fourth bar, so the paper never stops)
      if (section === 'groove' && newBar && beat.bar % 4 === 2) fire('poppers');
      // flames on the first and third beats of a drop's bars, a whoosh as the beat lands
      const onFlame = section === 'drop' && (beatN % 2 === 0) && beat.phase < 0.35;
      flames.uniforms.glow.value = onFlame ? 2.6 : 0;
      flameLight.intensity = onFlame ? 390 * (1 - beat.phase / 0.35) : 0;
      light('flame', flameLight);
      chakri.uniforms.glow.value = section === 'drop' ? 2.2 : 0;

      // the strobe: sixteenths through the build's last bar, a white hit on the drop
      const lastBarOfBuild = section === 'build' && u > 1 - 1 / 8 + 1e-6;
      if (calm) strobe.intensity = 0;
      else if (lastBarOfBuild) strobe.intensity = Math.floor(beat.beat * 4) % 2 ? 5700 : 0;
      else if (beat.drop && beat.phase < 0.15 && beatN % 4 === 0) strobe.intensity = 8800;
      else strobe.intensity = Math.max(0, strobe.intensity - dt * 57000);
      if (newBeat && section === 'drop') strobe.hex = colourFor(beat, beatN);
      else if (lastBarOfBuild) strobe.hex = 0xffffff;
      light('strobe', strobe);
    },
  };
}

const LASER_LEN = 50;
// a head's pool on the grass: metres across, how bright against its beam, how far it leans out
const POOL_M = 6;
const POOL_K = 0.32;
const POOL_LEAN = 2.5;
const DOWN = new THREE.Vector3(0, -1, 0);
const AIM = new THREE.Vector3();
const ONE = new THREE.Vector3(1, 1, 1);
const OFF = new THREE.Matrix4().makeScale(0, 0, 0);
const place = new THREE.Matrix4();
const turn = new THREE.Quaternion();
