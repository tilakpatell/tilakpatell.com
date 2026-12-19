// Hogsmeade station at night (the design’s §4.2, beat one): the scarlet
// engine standing at the platform with steam rolling off it along the
// carriages, their compartments lit; gas lamps down the platform, each with
// its pool of light on the flags; trolleys of trunks and the owls in their
// cages; the station house with its canopy, its clock and its lit windows;
// the signal past the platform’s end, pines on the bank, the dark hills
// behind and the village’s few lights up the glen. The students streaming
// down the platform; and at its end, Hagrid, his lantern held up, the
// brightest thing there.
//
// The set is drawn here in code and merged a material (./train.js the
// engine and the carriages, ./platform.js what stands on the platform,
// ./steam.js the steam); the cast lane’s Express (§4.10’s props) may still
// replace the train. The night here is the set’s own: a cold light from the
// sky and the moon behind the train for its edges, so the lamps’ warmth has
// something to be warm against; the lamps each shot looks along are real
// lights (the tier’s count, put at them on the cut), and every lamp and lit
// window lays its pool on the platform whether or not it has one. What
// stands back from the platform (the ground, the bank, the hills and the
// pines) is lit by the night alone, no lamp reaching it, and drawn after
// the platform and the train, so what they hide of it is never shaded.
//
// The set’s frame: the platform runs along +x, its edge at z 0.5, its top at
// y 0 (the track bed below, on the −z side); Hagrid stands at its far end.
//
//   (its numbers: ./sets.js’s STATION)
//   createStation({ rt, kit, tier, at }) → { group, step(dt, { camera, beat, since }), info(), dispose() }

import * as THREE from 'three';
import { MeshBasicNodeMaterial, MeshPhysicalNodeMaterial, MeshStandardNodeMaterial } from 'three/webgpu';
import { length, lights as lightsOf, smoothstep, uv, vec3 } from 'three/tsl';
import { createCrowd } from '../../cast/crowd';
import { CROWD, figure } from '../../cast/figures';
import { canvasTexture } from '../../../../lib/three/canvasTexture';
import { createRoomKit } from '../../rooms/kit';
import { walkOn } from './walkers';
import { STATION } from './sets';
import { seeded, shapes, release } from './build';
import { CARRIAGE, ENGINE, buildCarriage, buildEngine, windowsOf } from './train';
import { HOUSE, LAMP_H, buildBench, buildCage, buildCanopy, buildFence, buildHouse, buildLamp, buildSignBoard, buildSignal, buildTrolley, buildTrunk } from './platform';
import { createSteam } from './steam';
import { createBackdrop } from './backdrop';
import { livery } from './livery';
import { arrivalSurface } from './woodAndStone';

// how many of the lamps are real lights, and which, a shot at a time, the ones that shape it first: the
// wide from the platform’s west end looks along it past the lamps at −20 to 16; Hagrid’s close and the
// walk up the platform look on toward the house, the lamp at 28 behind him. (Two more, at −32 and 28 in
// the wide, lit little anybody saw, and every light is paid for at every pixel: their pools are cards, as
// every lamp’s is.)
const LIGHTS = { low: 1, mid: 4, high: 4, ultra: 6 };
const LIT_FOR = { station: [16, 4, -8, -20, 28, -32], hagrid: [16, 4, 28, -8, 40, -20] };

export function createStation({ rt = null, kit, tier = 'high', at = [0, 0, 0] }) {
  const group = new THREE.Group();
  group.name = 'arrival:station';
  group.position.set(...at);
  group.visible = false;
  // (this set’s own pieces in a kit of their own, merged in its frame, so they come and go with it)
  const K = createRoomKit({ tier });
  void kit;
  const { platform: P, track: T } = STATION;
  const rnd = seeded(17);
  // (a phone’s station: the same set with less of what is small or far, and fewer lights)
  const low = tier === 'low';
  const S = shapes(K, { round: low ? 0.5 : 1 });
  const own = []; // materials made here, freed here
  const lit = (hex, k = 0.5, o = {}) => {
    const c = new THREE.Color(hex);
    const m = new MeshStandardNodeMaterial({ color: c, emissive: c.clone().multiplyScalar(k), roughness: o.rough ?? 0.85, metalness: o.metal ?? 0 });
    own.push(m);
    return m;
  };
  // The Express's enamel. Out of the house's look (lib/three/houseNodes.js): under it the cab's, the tender's
  // and the carriages' flat sides came out a pink-grey however deep the red, a grey laid over whatever the paint
  // (a blue tried in its place came out grey-blue), from the look's bounce of the flags' colour up onto low,
  // upright faces; out of it they are scarlet, lit by the lamps. Its sheen turned down (a standard paint's, at a
  // glance along a flat side, read pink), and a little of the red's own glow, so it is red in the dark.
  const enamel = (hex, o = {}) => {
    const m = new MeshPhysicalNodeMaterial({ color: new THREE.Color(hex), emissive: new THREE.Color('#300306'), roughness: o.rough ?? 0.6, metalness: 0, specularIntensity: 0.2, side: o.side ?? THREE.FrontSide });
    m.userData.noHouse = true;
    own.push(m);
    return m;
  };
  const glass = new MeshStandardNodeMaterial({ color: 0x9fb4b8, transparent: true, opacity: 0.2, roughness: 0.06, metalness: 0, depthWrite: false });
  own.push(glass);
  // a pool of light on the ground: a card whose glow falls off from its middle, lighting the flags under it
  // rather than laid over them (what is under it times one and the light, as the castle's window pools do:
  // added, eight metres of it under a lamp the real light already lit was a flat yellow disc)
  const pool = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, fog: false });
  pool.blendEquation = THREE.AddEquation;
  pool.blendSrc = THREE.DstColorFactor;
  pool.blendDst = THREE.OneFactor;
  pool.userData.noHouse = true;
  const fall = smoothstep(0.5, 0.0, length(uv().sub(0.5)));
  pool.colorNode = vec3(1.0, 0.63, 0.3).mul(fall.mul(fall)).mul(1.6);
  own.push(pool);

  const surfaceMaps = new Map();
  const surface = (...args) => arrivalSurface(K, surfaceMaps, ...args);
  // (a warm grey stone, darker than it was: a pale flag under the moon read as frost, and the lamps' pools barely showed on it)
  const paving = surface('flags', '#7d7367', 4.8, 0.5); // (rain-wet: the lamps and the moon lie on it)
  const M = {
    // (the Express a deep scarlet enamel: with a third of metal the engine mirrored the night sky and read pink,
    // and the carriages' red a mauve; and a red as light as a scarlet swatch, lit by the lamps, the house's
    // Neutral tone mapper takes toward white, to salmon: so its value is low, and the lamps make it glow red)
    red: enamel('#8e0e15', { rough: 0.5 }),
    red2: enamel('#8e0e15', { rough: 0.5, side: THREE.DoubleSide }),
    carRed: enamel('#6c0a12', { rough: 0.65 }), // (deep and dull: the house's Neutral tone mapper takes a bright lit red to salmon)
    black: K.paint('#17171a', { rough: 0.5, metal: 0.45 }),
    soot: K.paint('#0b0b0c', { rough: 0.95 }),
    steel: K.paint('#a3a6aa', { rough: 0.32, metal: 0.9 }),
    brass: K.mat('brass'),
    gold: K.mat('gold'),
    copper: K.paint('#b46a3c', { rough: 0.3, metal: 0.95 }),
    roof: K.paint('#2a2c31', { rough: 0.8 }),
    roof2: K.paint('#1c1c20', { rough: 0.7, side: THREE.DoubleSide }),
    coal: K.paint('#0e0e10', { rough: 0.55, metal: 0.2 }),
    boards: K.mat('board'),
    varnish: K.paint('#8a5a2e', { rough: 0.45 }),
    glass,
    lamp: K.glow('#ffe2a8', 3.4),
    fire: K.glow('#ff8a2a', 3.2),
    fireglass: K.glow('#ff9a48', 0.9),
    lampglass: K.glow('#ffc070', 1.25, { transparent: true, opacity: 0.85 }),
    mantle: K.glow('#fff2c8', 4.2),
    inside: {
      floor: lit('#3a2a20', 0.35),
      ceiling: lit('#e8d9b4', 0.7),
      wood: lit('#8a5630', 0.55, { rough: 0.6 }),
      dark: lit('#4a2c18', 0.4),
      cloth: lit('#5c1f26', 0.55),
      linen: lit('#e6dcc4', 0.6),
      curtain: lit('#7a2028', 0.6),
      brass: lit('#c79a4a', 0.5, { rough: 0.3, metal: 0.8 }),
      trunk: lit('#5a3a22', 0.45),
      pane: lit('#ffd9a0', 0.8),
    },
    iron: K.mat('iron'),
    bench: surface('wood', '#916c4c', 2.2, 0.74),
    leather: K.paint('#5a3822', { rough: 0.68, scan: 'wood', metres: 0.5, strength: 0.25 }),
    leather2: K.paint('#5e2a22', { rough: 0.7 }), // (oxblood: the teal-grey trunks read as plastic)
    strap: K.paint('#2a1a10', { rough: 0.8 }),
    owlWhite: K.paint('#e8e4da', { rough: 0.95 }),
    owlTawny: K.paint('#8a6238', { rough: 0.95 }),
    owlBarn: K.paint('#c9a877', { rough: 0.95 }),
    owlEye: K.glow('#ffc94a', 1.2),
    fence: K.paint('#5c4a38', { rough: 0.9, scan: 'wood', metres: 1.2, strength: 0.35 }), // (stained timber: a white fence was the brightest thing in the night)
    stone: surface('stone', '#c5b49e', 3.4, 0.9),
    ashlar: K.mat('ashlar'),
    slate: K.mat('slate'),
    darkoak: K.mat('darkoak'),
    doorPanel: K.paint('#2c4a38', { rough: 0.6 }),
    frame: K.paint('#d6cfbd', { rough: 0.7 }),
    window: K.glow('#ffb765', 1.5),
    blind: K.glow('#d98a42', 0.8),
    pot: K.paint('#9a5a3c', { rough: 0.9 }),
    column: K.paint('#27382f', { rough: 0.5, metal: 0.5 }),
    valance: K.paint('#cfc6ae', { rough: 0.8 }),
    clockface: K.glow('#fff0cf', 1.5),
    churn: K.paint('#8a8d90', { rough: 0.4, metal: 0.85 }),
    bucket: K.paint('#a01c18', { rough: 0.5, metal: 0.3, side: THREE.DoubleSide }),
    signBoard: K.paint('#1d3a2a', { rough: 0.6 }),
    signalRed: K.paint('#b01c18', { rough: 0.5 }),
    signalGreen: K.glow('#4dffb0', 2.2),
  };

  // On a phone a draw is dear and a shade of brown is not: the set’s six dozen paints are worn as two
  // dozen (every black one black, every wood one wood, the glows three), so it is merged into fewer meshes.
  if (low) {
    M.spare = true;
    const same = (to, ...names) => names.forEach((n) => (M[n] = M[to]));
    same('black', 'soot', 'coal', 'iron', 'column', 'strap');
    same('steel', 'churn');
    same('brass', 'gold', 'copper');
    same('roof2', 'roof');
    same('red2', 'red', 'bucket', 'signalRed');
    same('bench', 'varnish', 'boards', 'darkoak', 'fence');
    same('leather', 'leather2', 'owlTawny', 'owlBarn', 'pot');
    same('frame', 'valance', 'owlWhite');
    same('signBoard', 'doorPanel');
    same('mantle', 'lamp', 'clockface', 'owlEye');
    same('window', 'fire', 'fireglass', 'blind');
    const I = M.inside;
    I.floor = I.dark = I.trunk = I.brass = I.wood;
    I.linen = I.pane = I.ceiling;
    I.curtain = I.cloth;
  }

  // the ground, the bank behind the track, the platform with its coping, its white edge and its ramp
  const px = (P.x0 + P.x1) / 2;
  const pw = P.x1 - P.x0;
  const backdrop = createBackdrop({ low });
  group.add(backdrop.group);
  K.box('stonedark', px, -1.2, T.z - 3.6, pw + 80, 1.75, 0.6);
  K.box(paving, px, -P.height, (P.z0 + P.z1) / 2, pw, P.height, P.z1 - P.z0);
  S.box('stonedark', px, -P.height / 2 - 0.06, P.z0 - 0.02, pw, P.height - 0.12, 0.06);
  S.box('ashlar', px, -0.05, P.z0 + 0.32, pw, 0.12, 0.72);
  S.box(M.frame, px, 0.012, P.z0 + 0.1, pw, 0.006, 0.14);
  S.box(paving, P.x1 + 3, -P.height / 2 - 0.02, (P.z0 + P.z1) / 2, 6.2, 0.14, P.z1 - P.z0, { rz: -Math.atan2(P.height, 6) });
  // the track: ballast with a shoulder, sleepers, chairs and the rails’ feet and heads
  const ballast = K.paint('#33302b', { scan: 'gravel', metres: 1.5, strength: 0.7 });
  const tx0 = P.x0 - 30;
  const tx1 = P.x1 + 40;
  S.box(ballast, (tx0 + tx1) / 2, T.y - 0.2, T.z, tx1 - tx0, 0.22, 3.3);
  for (let x = tx0; x < tx1; x += 0.72) {
    S.box('darkoak', x, T.y - 0.07, T.z, 0.26, 0.13, 2.5);
    if (!low) for (const dz of [-0.72, 0.72]) S.box(M.black, x, T.y + 0.005, T.z + dz, 0.2, 0.05, 0.3);
  }
  const railSteel = K.paint('#6f7276', { rough: 0.35, metal: 0.85 });
  for (const dz of [-0.72, 0.72]) {
    S.box(M.black, (tx0 + tx1) / 2, T.y + 0.02, T.z + dz, tx1 - tx0, 0.1, 0.03);
    S.box(railSteel, (tx0 + tx1) / 2, T.y + 0.045, T.z + dz, tx1 - tx0, 0.04, 0.07);
  }

  // the train: the engine and its tender, and three carriages behind them
  const E = STATION.engine.front;
  const by = T.y + 0.06; // the rail’s top
  {
    const C = CARRIAGE;
    livery(M.carRed, { kind: 'carriage', rail: by, carriage: { x0: E - ENGINE.length, repeat: C.length + C.gap, first: C.first, pitch: C.pitch, floor: 1.05, sill: C.sill, head: C.head } });
    for (const m of new Set([M.red, M.red2])) livery(m, { kind: 'engine', rail: by });
    if (!low) livery(M.black, { kind: 'soot', rail: by });
  }
  buildEngine(S.at(E, by, T.z), M);
  const spills = []; // [x, z, w, d]: the light the windows lay on the platform
  // (the camera never looks back down the train: the first carriage is the one in every shot, the second is
  // caught at the wide’s edge, and a third was built and lit for nobody)
  for (let c = 0; c < (low ? 1 : 2); c++) {
    const x1 = E - ENGINE.length - c * (CARRIAGE.length + CARRIAGE.gap);
    buildCarriage(S.at(x1, by, T.z), M, rnd, { spare: low });
    if (!low) for (const x of windowsOf(x1)) spills.push([x, P.z0 + 1.25, 1.9, 2.6]);
  }

  // the lamps down the platform, the benches between them, the fence behind
  const lampZ = P.z1 - 0.7;
  for (const x of STATION.lamps) {
    buildLamp(S, M, x, lampZ);
    // (the lamp's own throw at its foot, two metres: the real lights, moved shot by shot to the lamps that
    // shape it, light the flags from lamp to lamp, and a pool wider than this under one counted it twice)
    spills.push([x, lampZ - 0.3, 2, 2]);
  }
  for (const x of [-38, -26, -14, 10]) buildBench(S, M, x, P.z1 - 0.62);
  const H = HOUSE;
  buildFence(S, M, P.x0, H.x - H.w / 2 - 1.2, P.z1 + 0.05, { pitch: low ? 0.34 : 0.17 });
  buildFence(S, M, H.x + H.w / 2 + 1.2, P.x1, P.z1 + 0.05, { pitch: low ? 0.34 : 0.17 });
  // trolleys of trunks and cages, and the trunks stood about waiting for them
  for (const x of low ? [-17, -4.5, 7] : [-41, -29.5, -17, -4.5, 7]) buildTrolley(S, M, x, 5.25 + rnd() * 0.3, rnd);
  for (let i = low ? 6 : 0; i < 12; i++) {
    const x = -46 + i * 4.9 + rnd() * 2.2;
    if (STATION.lamps.some((l) => Math.abs(l - x) < 0.9)) continue;
    const z = 5.7 + rnd() * 0.5;
    const h = 0.36 + rnd() * 0.12;
    const ry = (rnd() - 0.5) * 0.5;
    buildTrunk(S, M, x, 0, z, 0.95, h, 0.56, ry, rnd() > 0.6 ? M.leather2 : M.leather);
    if (rnd() > 0.5) buildTrunk(S, M, x + 0.04, h, z, 0.78, 0.3, 0.48, ry + (rnd() - 0.5) * 0.4, M.leather);
    else if (rnd() > 0.4) buildCage(S, M, x, h, z, rnd);
  }
  // the station house under its roof, its canopy over the platform’s end, the clock
  const house = buildHouse(S, M, H);
  const canopy = buildCanopy(S, M, H);
  if (!low) for (const [x] of house.windows) spills.push([x, house.front - 1.4, 2.2, 2.8]);
  for (const [x, , z] of canopy.hung) spills.push([x, z, 3, 3]);
  // the running-in board on its posts: the station’s name, the site’s own lettering
  const signAt = [2, P.z1 - 0.38];
  buildSignBoard(S, M, signAt[0], signAt[1]);
  const signTex = typeof document === 'undefined' ? null : canvasTexture(paintSign('Hogsmeade'), rt?.gfx?.renderer ?? null, { wrap: false });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.62), new MeshBasicNodeMaterial({ map: signTex, color: new THREE.Color(0.5, 0.48, 0.42), fog: false }));
  sign.material.userData.noHouse = true;
  sign.position.set(signAt[0], 2.0, signAt[1] - 0.035);
  sign.rotation.y = Math.PI;
  group.add(sign);
  // The signal beyond the platform and the pools under its lamps.
  buildSignal(S, M, P.x1 + 8, T.z - 2.6, T.y);
  for (const [x, z, w, d] of spills) S.quad(pool, x, 0.02 + (w > 5 ? 0 : 0.004), z, w, d);

  // The windows of the village on the far hillside.
  const villageGeo = new THREE.PlaneGeometry(0.9, 0.9);
  const villageMat = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  villageMat.userData.noHouse = true;
  villageMat.colorNode = vec3(1, 0.62, 0.3).mul(smoothstep(0.5, 0.0, length(uv().sub(0.5)))).mul(2.2);
  const village = new THREE.InstancedMesh(villageGeo, villageMat, 26);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 26; i++) {
    const a = rnd();
    const x = 150 + a * 90;
    const z = 70 + rnd() * 60;
    m4.makeTranslation(x, backdrop.height(x, z) + 1.8, z);
    village.setMatrixAt(i, m4);
  }
  village.frustumCulled = false;
  group.add(village);

  // the steam: the chimney’s plume, the valves’ feather, the cocks blowing across the platform, the bank under the carriages
  const steam = createSteam({
    tier,
    lamps: { x0: STATION.lamps[0], pitch: STATION.lamps[1] - STATION.lamps[0], y: LAMP_H, z: lampZ, x1: E - ENGINE.length + 4 },
    vents: [
      { at: [E + ENGINE.chimney[0], by + ENGINE.chimney[1], T.z], v: [-0.5, 2.6, 0.1], spread: 0.5, lift: 0.1, life: [7, 11], size: [0.7, 6.5], dense: 0.3, share: 4 },
      { at: [E + ENGINE.valves[0], by + ENGINE.valves[1], T.z], v: [-0.2, 3.4, 0], spread: 0.35, lift: 0.3, life: [1.6, 2.6], size: [0.25, 2.2], dense: 0.2, share: 1 },
      { at: [E + ENGINE.cocks[0], by + ENGINE.cocks[1], T.z + ENGINE.cocks[2]], v: [-0.25, 0.2, 1.7], spread: 0.4, lift: 0.16, life: [3, 5], size: [0.35, 2.6], dense: 0.15, share: 2 },
      { at: [E - ENGINE.length - 12, by + 0.5, T.z + 1.0], v: [-0.1, 0.12, 0.55], spread: 0.3, lift: 0.07, life: [6, 10], size: [1.2, 4.2], dense: 0.16, share: 4, along: 26 },
    ],
  });
  group.add(steam.mesh);

  // the night’s own light, and the lamps’: the tier’s count of real ones, the fire in the cab (the canopy’s
  // own light is gone: the lamp at 28 lights its underside as well, and its hung lamps lay their pools)
  // (on a phone the moon’s share is the sky’s: every light is paid for at every pixel, and one that
  // is switched off is paid for all the same, so the ones a phone does not have are not made)
  // (the night a deep blue fill, less of it than it was: a strong sky and moon bleached the flags and the train's
  // scarlet to a frosty pink, and left the lamps' pools nothing to be warm against)
  const sky = new THREE.HemisphereLight(0x4f5d86, 0x17181d, low ? 1.4 : 0.9);
  group.add(sky);
  if (!low) {
    const moon = new THREE.DirectionalLight(0x9db4e6, 1.3);
    moon.position.set(-30, 60, -70);
    moon.target.position.set(0, 0, 0);
    group.add(moon, moon.target);
  }
  const lights = [];
  const lamps = LIGHTS[tier] ?? 4;
  const litAt = (shot) => LIT_FOR[shot].slice(0, lamps).forEach((x, i) => lights[i].position.set(x, LAMP_H - 0.25, lampZ - 0.15));
  for (let i = 0; i < lamps; i++) {
    // (each lamp's light wider and warmer: a pool of it on the flags from lamp to lamp, the night beyond)
    const l = new THREE.PointLight(0xffc58a, 24, 22, 1.4); // (its peak lower and less orange: by the lamp the flags blew out to cream, and an orange light on a deep red reads salmon)
    group.add(l);
    lights.push(l);
  }
  litAt('station');
  const fire = low ? null : new THREE.PointLight(0xff7a2a, 12, 7, 1.6);
  if (fire) {
    fire.position.set(E + ENGINE.cab[0], by + ENGINE.cab[1], T.z);
    group.add(fire);
  }

  // the head lamp's own warm light on the smokebox, the buffer beam and the flags before it
  if (!low) {
    const head = new THREE.PointLight(0xffc477, 16, 15, 1.6);
    head.position.set(E + ENGINE.headlamp[0] + 0.5, by + ENGINE.headlamp[1], T.z);
    group.add(head);
  }

  // the students streaming down the platform toward Hagrid; Hagrid with his lantern up
  const walkers = [];
  for (let i = 0; i < (tier === 'low' ? 10 : 22); i++) walkers.push({ x: -40 + i * 2.6 + rnd() * 1.6, z: 1.3 + rnd() * 1.9, v: 1.0 + rnd() * 0.25 });
  // (walking, and standing once they have come up to Hagrid: walkers.js; the crowd's second clip is the stand)
  const crowd = createCrowd({ rt, spots: walkers.map((w) => ({ at: [w.x, 0, w.z], yaw: Math.PI / 2 })), bodies: CROWD, clips: { idle: 'walk', cheer: 'idle' }, tier, sit: false });
  group.add(crowd.group);
  const hagrid = figure('hagrid', { rt, seed: 11 });
  hagrid.set({ base: 'lantern' });
  hagrid.group.position.set(...STATION.hagrid);
  hagrid.group.rotation.y = -Math.PI / 2 - 0.35;
  group.add(hagrid.group);
  // his lantern: an iron frame round the flame’s glass, a ring to hold it by, its light
  const lantern = new THREE.Group();
  const LK = createRoomKit({ tier });
  const LS = shapes(LK);
  LS.cyl('iron', 0, -0.17, 0, 0.1, 0.11, 0.03, 'y', { seg: 8 });
  LS.cyl('iron', 0, 0.16, 0, 0.05, 0.12, 0.07, 'y', { seg: 8 });
  for (let i = 0; i < 4; i++) LS.rod('iron', [Math.cos(i * 1.571 + 0.785) * 0.1, -0.16, Math.sin(i * 1.571 + 0.785) * 0.1], [Math.cos(i * 1.571 + 0.785) * 0.1, 0.13, Math.sin(i * 1.571 + 0.785) * 0.1], 0.008, { seg: 4 });
  LS.ring('iron', 0, 0.25, 0, 0.06, 0.008, 'z', { seg: 10, tube: 4 });
  LS.cyl(LK.glow('#ffb45c', 2.2, { transparent: true, opacity: 0.9 }), 0, -0.01, 0, 0.085, 0.085, 0.28, 'y', { seg: 8, open: true });
  LS.ball(LK.glow('#fff0c0', 5), 0, -0.04, 0, 0.04, { sy: 1.8, seg: 8 });
  LK.build(lantern, { shadows: false });
  // (a hand's width from his coat at 30 it bleached him a pale beige, and at 18 an ochre: 9, and less orange)
  const LANTERN = 9;
  const lanternLight = new THREE.PointLight(0xffc48a, LANTERN, 16, 1.6);
  // (a lantern held up lights the face over it: a little of its light put where his face can take it,
  // and on him alone: the set’s own surfaces are told the lights that reach them on the first frame)
  let face = null;
  if (!low) {
    face = new THREE.PointLight(0xffc898, 4, 7, 1.5);
    face.position.set(STATION.hagrid[0] - 2.2, 2.7, STATION.hagrid[2] + 1.9);
    group.add(face);
  }
  lantern.add(lanternLight);
  group.add(lantern);
  const built = K.build(group, { shadows: false });
  let shotLit = 'station';
  let farLit = false;
  const hand = new THREE.Vector3();
  const inv = new THREE.Matrix4();
  let t = 0;
  // (the walkers’ places, written in place each frame: nothing made in the loop)
  const spots = walkers.map((w) => ({ at: [w.x, 0, w.z], yaw: Math.PI / 2 }));
  const base = lights.map((l) => l.intensity);

  return {
    group,
    lights,
    ready: Promise.all([crowd.ready, hagrid.ready, backdrop.ready]),
    info: () => ({ ...built, steam: steam.count, lights: lights.length + 2, lamps }),
    step(dt, { camera, beat } = {}) {
      t += dt;
      // (the lamps’ lights put at the lamps this shot looks along: they move on the cut into Hagrid’s close)
      const shot = beat === 'station' || !beat ? 'station' : 'hagrid';
      if (shotLit !== shot) litAt((shotLit = shot));
      // (each surface told the lights that reach it, on the first frame the set is drawn: the far set the
      // night’s alone, the sky’s and the moon’s, the world’s and the set’s; the rest of the set those and
      // the lamps’, the lantern’s and the fire’s, but not the one on Hagrid’s face, which is his)
      if (!farLit) {
        farLit = true;
        let root = group;
        while (root.parent) root = root.parent;
        const night = [];
        // (the lights shown, as the renderer finds them: not the harbour’s, hidden with its set)
        root.traverseVisible((o) => {
          if (o.isLight && !o.isPointLight && !o.isSpotLight) night.push(o);
        });
        backdrop.setLights(lightsOf(night));
        const lit = lightsOf([...night, ...lights, lanternLight, ...(fire ? [fire] : [])]);
        for (const m of new Set([...K.materials(), ...LK.materials(), ...own])) {
          if (!('lightsNode' in m) || m.isMeshBasicNodeMaterial) continue;
          m.lightsNode = lit;
          m.needsUpdate = true;
        }
      }
      // (gas, not candles: the lamps breathe a little, the fire more)
      for (let i = 0; i < lights.length; i++) lights[i].intensity = base[i] * (0.96 + 0.04 * Math.sin(t * 5.3 + i * 1.9));
      if (fire) fire.intensity = 12 * (0.8 + 0.14 * Math.sin(t * 11.3) + 0.06 * Math.sin(t * 23.7));
      // (they come up short of Hagrid and stand; in his close shot, short of the camera, so nobody walks across it)
      walkOn(walkers, dt, beat === 'hagrid' ? STATION.hagrid[0] - 7 : STATION.hagrid[0] - 2.5);
      for (let i = 0; i < walkers.length; i++) {
        const w = walkers[i];
        spots[i].at[0] = w.x;
        const p = crowd.places[i];
        if (!p) continue;
        // (stood: the stand, once it is baked; walking on: the walk at the next step)
        if (w.stood && p.doing !== 'cheer') crowd.cheer((q) => q === p, 1e6);
        else if (!w.stood && p.doing === 'cheer') p.until = 0;
      }
      crowd.move(spots);
      crowd.step(dt, { camera });
      hagrid.tick(dt);
      // the lantern in his hand, or held up where his hand would be before he has come
      const b = hagrid.bone('RightHand');
      if (b) {
        b.getWorldPosition(hand);
        inv.copy(group.matrixWorld).invert();
        hand.applyMatrix4(inv);
        lantern.position.set(hand.x, hand.y - 0.3, hand.z);
      } else lantern.position.set(STATION.hagrid[0] - 0.4, 2.3, STATION.hagrid[2] + 0.3);
      lanternLight.intensity = LANTERN * (0.9 + 0.1 * Math.sin(t * 9.7)); // (its flicker about its own 9: a stray 30 here undid the 9 above)
    },
    dispose() {
      backdrop.dispose();
      crowd.dispose();
      hagrid.dispose();
      steam.dispose();
      K.dispose();
      LK.dispose();
      for (const m of own) m.dispose();
      for (const map of surfaceMaps.values()) map.dispose();
      sign.geometry.dispose();
      sign.material.dispose();
      signTex?.dispose();
      villageGeo.dispose();
      villageMat.dispose();
      release(group);
      group.removeFromParent();
    },
  };
}

// the station’s name, painted on a board: cream letters on dark green, a gold rule
function paintSign(text) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 192;
  const g = c.getContext('2d');
  g.fillStyle = '#1d3a2a';
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = '#c9a24a';
  g.lineWidth = 8;
  g.strokeRect(14, 14, c.width - 28, c.height - 28);
  g.fillStyle = '#efe4c8';
  g.font = '600 104px Cinzel, Georgia, serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text.toUpperCase(), c.width / 2, c.height / 2 + 6);
  return c;
}
