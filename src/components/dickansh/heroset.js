// The party at Granby Ct, put together: the mansion (./mansion.js), the
// things at the party (./heroprops.js), its garden (./herogrounds.js), its
// people (./herofolk.js) and its sparks (./herofx.js), lit for a night that
// doesn’t end. The red carpet runs up from the gate through a tunnel of
// lights, between the photographers and the sparklers, to the LED dance
// floor in the middle of the lawn, where the hero dances on a dais under the
// disco ball with his backup dancers round him. The stage is to the west, the video wall over it and BLOCKBUSTER HIT
// over that; the food is in front of the stage, the romance to the east, the
// rain behind the stage, the pool between the floor and the house.
//
// buildVenue({ detail, reduced, progress }) → { scene, screen, spots, portal, tiffin (./tiffin/house.js),
//   shot(cue, t) → { pos, look, fov } (the entry’s camera), update(dt, t,
//   cue, beat), fire(what), setPower(p), setView(px), setCalm(on) (no
//   strobe, the flashes dimmed), ready, dispose }
// `beat`: the music's clock (./beatclock.js clockAt): the floor, the crowd,
// the hero, the beams and the rave (./herorave.js) all move on it
// `fire`: 'confetti', 'glitter', 'fireworks', 'boom', 'poppers', 'flashmob',
//   'rockets' (bursts high over the lawn, and over the mela: ./granbymela.js)

import * as THREE from 'three';
import { ARCH_SWAG, PARTY_VIEW } from './hero';
import { createKit, cutout, neonSign, paint } from './herokit';
import { GATE_Z, MANSION, buildMansion, garland, lamp } from './mansion';
import { buildTiffin } from './tiffin/house';
import { dressFacade } from './mansionfacade';
import * as P from './heroprops';
import { DRUMMER, TROUPE, guestOf } from './herodress';
import { createFolk } from './herofolk';
import { createPartyMeshy, meshyPlan } from './heromeshy';
import { createHeroCrowd, handOver } from './herocrowd';
import { createHeroBody } from './herobody';
import { createHeroFigure } from './herofigure';
import { crownHero } from './herolabel';
import { lawnTexture, plantGrounds } from './herogrounds';
import { dressGround, dressProps } from './herosurfaces';
import { buildHorizon } from './granbyhorizon';
import { foodStalls } from './herostalls';
import { partyLights } from './herolights';
import { beamGeometry, beamMaterial, searchlight } from './herobeams';
import { createFxPool } from './herofx';
import { THRONE, buildThrone } from './herothrone';
import { buildRave } from './herorave';
import { createWants } from './fxlight';
import { buildElephants } from './heroelephants';
import { buildDesi } from './herodesi';
import { buildMela } from './granbymela';
import { BPM } from './hero';

export const FLOOR = { x: 0, z: 8, w: 18, d: 16 };
export const DAIS = new THREE.Vector3(THRONE.x, THRONE.top, THRONE.z); // (his throne: ./herothrone.js)
const FLOOR_TOP = 0.16; // (the LED floor's top: who's on it stands this far up)
const onFloor = (x, z) => Math.abs(x - FLOOR.x) < FLOOR.w / 2 + 0.3 && Math.abs(z - FLOOR.z) < FLOOR.d / 2 + 0.3;
const CARPET_END = 17.5;
export const WIND = [4.3, 0, 23.4]; // the wind machine (./partywalk.js keeps it solid)
const STAGE = { x0: -26, x1: -18, z: 8, w: 22, h: 1.4 };
const WALL = { x: -25.4, y: 10, z: 8, w: 18, h: 10 };

// (each tile a panel of LEDs behind a frosted top: seen close, its lights are
// dots in the dark and the floor is dimmer, so it doesn't glare at you as you
// stand on it; seen from across the lawn the dots are less than a pixel, and
// the panel is its dots' average, a little under the sheet of light it was)
const FLOOR_VS = /* glsl */ `
varying vec2 vUv;
varying float vDist;
void main() {
  vUv = uv;
  vec4 v = modelViewMatrix * vec4(position, 1.0);
  vDist = -v.z;
  gl_Position = projectionMatrix * v;
}`;

// the floor on the music's clock (./beatclock.js): `mode` 0 the groove (its
// colours a new set each bar, every tile kicked on the beat), 1 a build (one
// saffron, a muggulu's dots and lotus lines drawn out from his throne as it
// goes), 2 the drop (rings out from the throne on every beat, the tiles
// flipping, a new colour each beat), 3 a break (deep, breathing slow)
const FLOOR_FS = /* glsl */ `
varying vec2 vUv;
varying float vDist;
uniform float time;
uniform float hit;
uniform float phase;
uniform float beatN;
uniform float bar;
uniform float mode;
uniform float u;
uniform vec2 tiles;
uniform vec2 centre;
float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 hue(float x) { return 0.5 + 0.5 * cos(6.2832 * (x + vec3(0.0, 0.33, 0.67))); }
void main() {
  vec2 g = vUv * tiles;
  vec2 cell = floor(g);
  vec2 f = fract(g);
  float r = h(cell);
  vec2 c = cell + 0.5 - centre;
  float dist = length(c);
  float ang = atan(c.y, c.x);
  float border = smoothstep(0.0, 0.07, min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)));
  vec3 col;
  float k;
  if (mode < 0.5) {
    float wave = sin(dist * 0.9 - time * 4.0);
    float on = step(0.45, 0.5 + 0.5 * sin(time * (1.0 + r * 2.0) + r * 30.0));
    col = hue(fract(bar * 0.137) + r * 0.18 + wave * 0.06);
    k = 0.25 + 1.6 * max(on, 0.5 + 0.5 * wave) + hit * 0.9;
  } else if (mode < 1.5) {
    // the muggulu: rice-flour dots on every tile, the lotus's lines drawn out from the throne
    vec2 m = g - centre;
    float md = length(m);
    float petal = abs(fract(md * 0.42 + 0.22 * cos(atan(m.y, m.x) * 8.0)) - 0.5);
    float line = smoothstep(0.06, 0.0, petal - 0.02) * step(md, u * 13.0);
    float pip = smoothstep(0.16, 0.06, length(f - 0.5));
    col = mix(vec3(1.0, 0.45, 0.06), vec3(1.0, 0.95, 0.8), line);
    k = 0.18 + pip * 0.5 + line * 2.4 + hit * 0.35 * u;
  } else if (mode < 2.5) {
    float ring = smoothstep(1.1, 0.0, abs(dist - phase * 15.0));
    float check = mod(cell.x + cell.y + beatN, 2.0);
    col = hue(fract(bar * 0.137 + beatN * 0.31) + ring * 0.25);
    k = 0.75 + 2.0 * max(ring, check * hit) + hit * 0.9;
  } else {
    col = mix(vec3(0.16, 0.08, 0.7), vec3(0.6, 0.15, 0.9), 0.5 + 0.5 * sin(dist * 0.6 - time));
    k = 0.15 + 0.45 * (0.5 + 0.5 * sin(time * 1.5 + dist * 0.5));
  }
  col *= k * border;
  // the disco ball’s specks, going round
  vec2 p = (vUv - 0.5) * tiles;
  float a = atan(p.y, p.x) + time * 0.6;
  vec2 q = vec2(a * 5.0, length(p) * 1.4);
  col += vec3(1.0, 0.95, 0.85) * smoothstep(0.14, 0.0, length(fract(q) - 0.5)) * 1.6;
  // the panel's LEDs, six by six, faded to their average once smaller than a pixel
  float px = length(fwidth(g));
  float dots = smoothstep(0.36, 0.18, length(fract(f * 6.0) - 0.5));
  col *= mix(0.12 + dots * 1.15, 0.4, smoothstep(0.05, 0.14, px));
  // and nearer the eye, less of it: no sheet of light underfoot
  col *= mix(0.8, 2.0, smoothstep(3.0, 16.0, vDist));
  gl_FragColor = vec4(col, 1.0);
}`;

const pick = (list, i) => list[i % list.length];
// a breath between slices of the making: the next frame, or a moment where there are no frames (a tab out of sight, a test)
const SLICES = 17;
const breath = () =>
  new Promise((ok) => {
    const done = () => (clearTimeout(t), ok());
    const t = setTimeout(done, 40);
    globalThis.requestAnimationFrame?.(done);
  });
const hash = (n) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const ease = (u) => u * u * (3 - 2 * u);
const lerp = (a, b, k) => a + (b - a) * k;

export async function buildVenue({ detail = 'high', reduced = false, progress } = {}) {
  // (made in slices with a breath between them, so the page goes on drawing while the party's
  // made instead of stopping for all of it at once: `progress(k)`, k to 1, says how far)
  let sliced = 0;
  const slice = async () => {
    progress?.(Math.min(1, ++sliced / SLICES));
    await breath();
  };
  const low = detail === 'low';
  const fxScale = low ? 0.35 : detail === 'mid' ? 0.65 : 1;
  const kit = createKit({ bead: low ? -1 : 1, few: true, exact: !low, coarse: low }); // (the plain materials in a few draws on every tier: ./herokit.js flatten())
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x07030c, 0.0065);
  const movers = [];
  const move = (x) => (x?.update && movers.push(x), x);

  // the night: its sky (./granbyhorizon.js, with the neighbourhood), a moon’s light, colour from the floor and the stage
  scene.add(new THREE.HemisphereLight(0x8a6aff, 0x1a0a14, 0.3)); // (dim: the party's own lights do the lighting)
  const moon = new THREE.DirectionalLight(0xb8c4ff, 0.4);
  moon.position.set(-30, 60, 40);
  scene.add(moon);
  const floorLights = [new THREE.PointLight(0xff2fa0, 120, 26, 2), new THREE.PointLight(0x2fd0ff, 120, 26, 2)];
  floorLights[0].position.set(-5, 4, FLOOR.z);
  floorLights[1].position.set(5, 4, FLOOR.z);
  if (!low) floorLights.forEach((l) => scene.add(l));
  const stageLight = new THREE.PointLight(0xffb060, 174, 30, 2);
  stageLight.position.set(-16, 8, STAGE.z);
  scene.add(stageLight);
  // (his spotlight, from a truss up in front and to his left, the one light at
  // the party that casts a shadow: his, across the dais. Only his figure is in
  // its map, only the dais takes it, and the map is small; none on low. All four fall
  // off as real lights do, as strong as before where they land: floor 4 m, stage 8, dais 13.4)
  const heroLight = new THREE.SpotLight(0xfff0d0, 1120, 24, 0.32, 0.5, 2);
  heroLight.position.set(DAIS.x + 3.5, 13, DAIS.z + 4.5);
  heroLight.target.position.copy(DAIS);
  if (!low) {
    heroLight.castShadow = true;
    const size = detail === 'high' ? 1024 : 512;
    heroLight.shadow.mapSize.set(size, size);
    Object.assign(heroLight.shadow.camera, { near: 8, far: 20 });
    heroLight.shadow.bias = -0.0004;
    heroLight.shadow.normalBias = 0.03;
  }
  scene.add(heroLight, heroLight.target);

  // the ground: the lawn, the drive under the carpet
  const lawn = kit.mat('lawn', { map: kit.keep(lawnTexture(66)), roughness: 1 });
  const paving = kit.mat('paving', { color: 0x8a8070, roughness: 0.9 });
  kit.addGeo(new THREE.CircleGeometry(66, 64).rotateX(-Math.PI / 2), lawn, { p: [0, 0, 0] });
  kit.add('box', paving, { p: [0, 0.02, (GATE_Z + 16) / 2], s: [6, 0.04, GATE_Z - 16 + 4] });

  const mansion = move(buildMansion(kit, scene, { detail }));
  await slice();
  const facade = dressFacade(kit, scene, { detail }); // (the life on its front: ./mansionfacade.js)
  await slice();
  const grounds = move(plantGrounds(scene, { detail }));
  await slice();
  const horizon = move(buildHorizon(kit, scene, { detail })); // (the sky, and the neighbourhood past the bounds)
  const lights = move(partyLights(scene, { detail })); // (the house's serial sets, the washes, the pools of light)
  await slice();
  const tiffin = buildTiffin(scene, { detail }); // (the Tiffin House across the court: ./tiffin/house.js; its life is ./tiffin/run.js's)

  // the red carpet, its gold edges, the posts and ropes, and the tunnel of lights over it
  const red = kit.mat('carpet', { color: 0xa80c1c, roughness: 0.95 });
  const gold = kit.mat('gold', { color: 0xe6b04a, metalness: 1, roughness: 0.22 });
  const len = GATE_Z - CARPET_END + 2;
  kit.add('box', red, { p: [0, 0.06, CARPET_END + len / 2 - 1], s: [3.2, 0.04, len] });
  for (const s of [-1, 1]) kit.add('box', gold, { p: [s * 1.62, 0.07, CARPET_END + len / 2 - 1], s: [0.08, 0.05, len] });
  // the bright green turf either side of it, as on the night
  const turf = kit.mat('turf', { color: 0x2c9a35, roughness: 0.92 });
  for (const s of [-1, 1]) kit.add('box', turf, { p: [s * 2.7, 0.045, CARPET_END + len / 2 - 1], s: [2, 0.03, len] });
  const groundWorn = dressGround(kit, { detail }); // (grass, stone, the carpet's nap and the gold's marks: ./herosurfaces.js)
  const rope = kit.mat('rope', { color: 0x7a0010, roughness: 0.6 });
  for (let z = CARPET_END + 1; z < GATE_Z - 1; z += 2.4)
    for (const s of [-1, 1]) {
      kit.add('cyl', gold, { p: [s * 2.1, 0.5, z], s: [0.08, 1, 0.08] });
      kit.shade(s * 2.1, z, 0.42);
      kit.add('sphere', gold, { p: [s * 2.1, 1.02, z], s: 0.16 });
      kit.add('cyl', rope, { p: [s * 2.1, 0.88, z + 1.2], r: [Math.PI / 2, 0, 0], s: [0.05, 2.3, 0.05] });
    }
  const arches = [];
  for (let i = 0; i < 7; i++) {
    const z = 20 + i * 3.6;
    arches.push(z);
    kit.addGeo(new THREE.TorusGeometry(3.4, 0.09, 8, 40, Math.PI), gold, { p: [0, 0, z] });
    const bulbs = [];
    for (let k = 0; k <= 24; k++) {
      const a = (k / 24) * Math.PI;
      bulbs.push(new THREE.Vector3(Math.cos(a) * 3.4, Math.sin(a) * 3.4, z + 0.12));
    }
    // (bulbs a little over white, warm and tinted: at three times white every one burnt to the same white disc)
    scene.add(kit.beads(bulbs, i % 2 ? [0xffcf86, 0xff86d4] : [0xffcf86, 0x86d8ff], 0.055, 1.3));
    // (the marigolds swag between the arch's shoulders, over a walker's head: nothing across the carpet to walk into)
    if (i % 2 === 0) scene.add(garland(kit, new THREE.Vector3(-ARCH_SWAG.x, ARCH_SWAG.y, z + 0.05), new THREE.Vector3(ARCH_SWAG.x, ARCH_SWAG.y, z + 0.05), ARCH_SWAG.sag));
  }
  for (let z = 21.8; z < GATE_Z - 2; z += 7.2)
    for (const s of [-1, 1]) {
      lamp(kit, s * 4.4, z, 0.9);
      kit.shade(s * 4.4, z, 0.9);
    }

  await slice();
  // the cutouts at the gate: the Rebel Star, and the birthday boy
  const big = cutout(kit, { top: 'REBEL STAR', name: 'PRABHAS', sub: 'DARLING · MASS', w: 6, h: 12, sword: true });
  big.position.set(-9.5, 6.4, GATE_Z - 3);
  big.rotation.y = 0.25;
  scene.add(big);
  const his = cutout(kit, { top: 'SWEET 16 · MASS ENTRY', name: 'DICKANSH', sub: 'THE HERO · తగ్గేదే లే', w: 6, h: 12, towel: true, gesture: true, ray: '#2a6fd8' });
  his.position.set(9.5, 6.4, GATE_Z - 3);
  his.rotation.y = -0.25;
  scene.add(his);
  for (const s of [-1, 1]) {
    kit.add('box', kit.mat('scaffold', { color: 0x333333, metalness: 0.6 }), { p: [s * 9.5 + s * 0.6, 6, GATE_Z - 3.8], s: [0.2, 12, 0.2] });
    kit.shade(s * 9.5, GATE_Z - 3.2, 6.8, 2.2, -s * 0.25);
    scene.add(garland(kit, new THREE.Vector3(s * 9.5 - 3, 12.3, GATE_Z - 2.95 + s * 0.6), new THREE.Vector3(s * 9.5 + 3, 12.3, GATE_Z - 2.95 - s * 0.6), 2.2));
  }

  // the dance floor: LED tiles, a gold rim, the hero’s dais in the middle
  const floorMat = kit.keep(new THREE.ShaderMaterial({ vertexShader: FLOOR_VS, fragmentShader: FLOOR_FS, uniforms: { time: { value: 0 }, hit: { value: 0 }, phase: { value: 0 }, beatN: { value: 0 }, bar: { value: 0 }, mode: { value: 0 }, u: { value: 0 }, tiles: { value: new THREE.Vector2(FLOOR.w, FLOOR.d) }, centre: { value: new THREE.Vector2(FLOOR.w / 2 + THRONE.x - FLOOR.x, FLOOR.d / 2 - (THRONE.z - FLOOR.z)) } } }));
  const floor = new THREE.Mesh(kit.keep(new THREE.PlaneGeometry(FLOOR.w, FLOOR.d)), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(FLOOR.x, FLOOR_TOP, FLOOR.z);
  scene.add(floor);
  kit.add('box', kit.mat('floorEdge', { color: 0x111111, roughness: 0.4 }), { p: [FLOOR.x, 0.07, FLOOR.z], s: [FLOOR.w + 0.6, 0.14, FLOOR.d + 0.6] });
  // (the dais, ivory marble in a gold rim, in materials of its own: they're what takes his shadow)
  const dais = [kit.mat('daisRim', { color: 0xe6b04a, metalness: 1, roughness: 0.22 }), kit.mat('daisTop', { color: 0xe4d6bf, roughness: 0.38, metalness: 0 })].map(kit.live);
  move(P.discoBall(kit, scene, [FLOOR.x, 12.5, FLOOR.z], 1.7));
  move(P.mirrorCeiling(kit, scene, [FLOOR.x, 11, FLOOR.z], 12, low ? 14 : 28)); // (its posts stand off the floor, either side)

  await slice();
  // the stage, the truss and the wall of video over it, the neon over that
  const black = kit.mat('stageBlack', { color: 0x0e0b10, roughness: 0.5 });
  const truss = kit.mat('truss', { color: 0x9aa0a8, metalness: 0.9, roughness: 0.35 });
  kit.add('box', black, { p: [(STAGE.x0 + STAGE.x1) / 2, STAGE.h / 2, STAGE.z], s: [STAGE.x1 - STAGE.x0, STAGE.h, STAGE.w] });
  // (three steps: a fourth would be no height at all, and a box squashed flat has no normals, which bloom spreads as black over the frame)
  for (let i = 0; i < 3; i++) kit.add('box', black, { p: [STAGE.x1 + 0.3 + i * 0.4, (STAGE.h * (3 - i)) / 8, STAGE.z], s: [0.4, (STAGE.h * (3 - i)) / 4, 6] });
  for (const dz of [-WALL.w / 2 - 0.6, WALL.w / 2 + 0.6]) kit.add('box', truss, { p: [WALL.x, 9.5, WALL.z + dz], s: [0.5, 19, 0.5] });
  kit.add('box', truss, { p: [WALL.x, WALL.y + WALL.h / 2 + 0.5, WALL.z], s: [0.5, 0.5, WALL.w + 1.7] });
  kit.add('box', black, { p: [WALL.x - 0.25, WALL.y, WALL.z], s: [0.3, WALL.h + 0.6, WALL.w + 0.6] });
  const wallTex = kit.keep(
    paint(1024, 576, (g, w, h) => {
      const bg = g.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#3a0a5a');
      bg.addColorStop(1, '#b3122e');
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      g.textAlign = 'center';
      g.fillStyle = '#ffd24a';
      g.font = "900 150px 'Arial Black', Impact, sans-serif";
      g.fillText('HAPPY 16TH', w / 2, h * 0.45);
      g.fillStyle = '#ffffff';
      g.font = "900 120px 'Arial Black', Impact, sans-serif";
      g.fillText('DICKANSH', w / 2, h * 0.75);
    }),
  );
  const wallMat = kit.keep(new THREE.MeshBasicMaterial({ map: wallTex, toneMapped: false }));
  wallMat.color.setScalar(1.5);
  // (while the page's player is laid on it, the wall is a hole in the picture instead: it writes
  // nothing but a see-through black, so the player under the canvas shows there, behind
  // whoever stands in front of it, as the hall's screen does, ./talkies.js)
  const holeMat = kit.keep(new THREE.MeshBasicMaterial({ color: 0x000000, opacity: 0, blending: THREE.NoBlending, toneMapped: false, fog: false }));
  const wall = new THREE.Mesh(kit.keep(new THREE.PlaneGeometry(WALL.w, WALL.h)), wallMat);
  wall.position.set(WALL.x, WALL.y, WALL.z);
  wall.rotation.y = Math.PI / 2;
  scene.add(wall);
  const blockbuster = neonSign(kit, [{ text: 'BLOCKBUSTER HIT', color: '#ff2fa0' }], { w: 16, h: 3.2, frame: '#ffd23a', k: 0.1 });
  blockbuster.position.set(WALL.x, WALL.y + WALL.h / 2 + 2.6, WALL.z);
  blockbuster.rotation.y = Math.PI / 2;
  scene.add(blockbuster);
  for (const [dz, text, color] of [
    [-WALL.w / 2 - 3.4, 'TOLLYWOOD AFTER DARK', '#2fd0ff'],
    [WALL.w / 2 + 3.4, 'TOLLYWOOD × BOLLYWOOD MADNESS', '#ffd23a'],
  ]) {
    const n = neonSign(kit, [{ text, color, size: 120 }], { w: 5.4, h: 2.6, frame: color, k: 2.2 });
    n.position.set(WALL.x + 1, 6.5, WALL.z + dz);
    n.rotation.y = Math.PI / 2;
    scene.add(n);
    kit.add('box', truss, { p: [WALL.x + 1, 3.2, WALL.z + dz], s: [0.3, 6.4, 0.3] });
  }
  const dj = P.djBooth(kit, scene, [STAGE.x1 - 2.2, STAGE.h - 2.6, STAGE.z], Math.PI / 2);
  P.confettiCannon(kit, [STAGE.x1 - 0.8, STAGE.h, STAGE.z - 9], [0, 0, -0.7]);
  P.confettiCannon(kit, [STAGE.x1 - 0.8, STAGE.h, STAGE.z + 9], [0, 0, -0.7]);
  P.microphone(kit, scene, [STAGE.x1 - 1.2, STAGE.z + 5], 1.5, 1, STAGE.h);
  for (const dz of [-6.5, 6.5]) kit.add('cyl', kit.mat('plinthWhite', { color: 0xe8e2d8, roughness: 0.4 }), { p: [STAGE.x1 - 3.2, STAGE.h + 0.4, STAGE.z + dz], s: [1.4, 0.8, 1.4] });
  // the stage’s beams, sweeping the sky, and the searchlights at the gate for the premiere
  const beamGeo = beamGeometry(kit, 0.15, 2.6, 40);
  const beams = [];
  const beamTime = { value: 0 }; // (one clock for every beam's motes)
  const beam = (x, y, z, hex, strength, sweeps = true) => {
    const m = beamMaterial(kit, hex, strength, 40, beamTime);
  const b = new THREE.Mesh(beamGeo, m);
    b.position.set(x, y, z);
    scene.add(b);
    if (sweeps) beams.push(b);
    return b;
  };
  [0xff2fa0, 0x2fd0ff, 0xffd23a, 0x7aff6a, 0xff2fa0, 0x2fd0ff].forEach((hex, i) => beam(WALL.x + 0.6, WALL.y + WALL.h / 2 + 0.6, WALL.z - 8 + i * 3.2, hex, 0.9));
  // (a premiere's searchlights on their trailers: warm carbon-arc white, either side of the gate, crossing high over it)
  const search = [searchlight(kit, scene, [-13, GATE_Z + 3], { time: beamTime }), searchlight(kit, scene, [13, GATE_Z + 3], { time: beamTime })];

  await slice();
  // everything else at the party
  move(P.ledCubes(kit, scene, low ? 8 : 16, (i) => [Math.cos(i * 0.8) * (17 + (i % 3) * 3), 6.5 + (i % 4) * 1.2, FLOOR.z + Math.sin(i * 0.8) * (15 + (i % 3) * 3), 1 + (i % 3) * 0.4]));
  move(P.discoMushrooms(kit, [[-30, -42, 1.3], [32, -36, 1.2], [46, -10, 1.4], [-46, 6, 1.4], [-40, 30, 1.1], [42, 34, 1.2], [-18, -26, 0.9], [20, 40, 1]]));
  move(P.tubeMen(kit, scene, [[-8, 50], [8, 50], [-13, 53], [13, 53], [-18, 48], [18, 48]]));
  move(P.giantShades(kit, scene, [16, 16, MANSION.front - 6], 7));
  move(P.dancingHorse(kit, scene, [-15, 0, 32, 0]));
  P.champagneTower(kit, scene, [17, -16]);
  P.trophies(kit, scene, [-14, 22], Math.PI / 2);
  const awards = neonSign(kit, [{ text: 'TOLLYWOOD AWARDS', color: '#ffd23a', size: 110 }], { w: 5, h: 1.1, frame: '#ffd23a', k: 2 });
  awards.position.set(-14.9, 3.4, 22);
  awards.rotation.y = Math.PI / 2;
  scene.add(awards);
  const proposal = P.heartArch(kit, scene, [24, 22]);
  move(P.heartsBalloons(kit, scene, [[20, 4.5, 26], [21, 5.2, 27], [27, 4.8, 26], [28, 5.5, 25], [19.5, 5.8, 22]]));
  const bench = P.breakupBench(kit, scene, [-40, -12], Math.PI / 2, { lit: !low });
  for (let i = 0; i < 6; i++) kit.add('sphere', kit.mat('cloud', { color: 0x3a3a48, roughness: 1 }), { p: [bench.rainAt[0] + (i - 2.5) * 0.7, 6.4 + (i % 2) * 0.3, bench.rainAt[2] + (i % 3) * 0.3], s: 1.6 });
  P.rainDance(kit, scene, [-34, -28]);
  move(P.mandap(kit, scene, [38, 10], 0, { lit: !low }));
  const food = foodStalls(kit, scene);
  P.bananaLeafTable(kit, [-22, 38], 0, 8);
  move(P.windMachine(kit, scene, WIND, -Math.PI / 2)); // (to the carpet's side, blowing across it: not in front of the floor)
  // (and where each stands, a soft shadow on the lawn: ./herokit.js shade)
  for (const [x, z, k] of [[-30, -42, 1.3], [32, -36, 1.2], [46, -10, 1.4], [-46, 6, 1.4], [-40, 30, 1.1], [42, 34, 1.2], [-18, -26, 0.9], [20, 40, 1]]) kit.shade(x, z, 2.2 * k);
  for (const [x, z] of [[-8, 50], [8, 50], [-13, 53], [13, 53], [-18, 48], [18, 48]]) kit.shade(x, z, 1.5);
  kit.shade(-15, 32, 2.8, 1.4);
  kit.shade(17, -16, 2.4);
  kit.shade(-14, 22, 1.6, 3.2);
  kit.shade(-40, -12, 1.4, 2.6);
  kit.shade(38, 10, 7.5);
  kit.shade(-22, 38, 9.4, 2.2);
  kit.shade(WIND[0], WIND[2], 1.8);
  // the couple’s spotlight
  const coupleAt = [13, 31];
  beam(coupleAt[0], 14, coupleAt[1], 0xffd9b8, 0.28, false).scale.set(0.7, 0.36, 0.7); // (straight down on them, not swept; soft: seen across the lawn it was a solid cream wedge)
  // the statues’ plinths on the lawn
  const statueSpots = [[13, 2], [13, 14], [-13, 2], [-13, 14]];
  for (const [x, z] of statueSpots) {
    kit.add('cyl', kit.mat('plinthWhite'), { p: [x, 0.6, z], s: [1.3, 1.2, 1.3] });
    kit.shade(x, z, 2.1);
  }

  await slice();
  // the people
  const rows = [];
  const add = (r) => (rows.push({ y: onFloor(r.x, r.z) ? FLOOR_TOP : 0, ...r }), rows.length - 1);
  // (he's drawn in his own look, ./herobody.js; his row keeps his place and his dance)
  const HERO = add({ x: 0, z: 28, face: Math.PI, kind: 'walk', seed: 0.5, scale: 0, blob: 1.1 });
  // the flag dancers either side of the carpet, as on the night: white lehengas worked in gold, a red
  // band at the hem, red blouses and sheer white veils, a big white flag each (./herodress.js TROUPE)
  // (on every tier but low, the drummers at the gate and a few round him are Meshy's people with a skeleton each: ./heromeshy.js)
  const meshy = meshyPlan({ detail, dais: DAIS, gate: GATE_Z });
  for (let z = CARPET_END + 2; z < GATE_Z - 2; z += 3.4) for (const side of [-1, 1]) add({ x: side * 3.3, z: z + (side > 0 ? 1.7 : 0), face: side > 0 ? -Math.PI / 2 : Math.PI / 2, kind: 'wave', seed: z * 0.7 + side, hold: 'flag', ...TROUPE });
  // his backup dancers, in two rows behind him, all on the same beat: the same troupe, as on the night's stage
  const backup = [];
  for (let i = 0; i < 8; i++) backup.push(add({ x: DAIS.x + (i % 4) * 2.2 - 3.3, z: DAIS.z - 2.6 - Math.floor(i / 4) * 2, face: 0, kind: 'bolly', seed: 4, ...TROUPE }));
  // the floor, packed: as many as fit a stride apart (so a walker still gets through), clear of
  // his throne's step, his dancers, the tower and the lane he walks in by
  const KINDS = ['disco', 'bolly', 'thumka', 'theenmaar', 'disco', 'uncle', 'bhangra', 'pushpa'];
  const crowd = [];
  const kept = [];
  const want = low ? 24 : detail === 'mid' ? 60 : 96;
  const clear = (x, z) =>
    Math.hypot(x - DAIS.x, z - DAIS.z) > THRONE.stepR + 0.6 &&
    !(Math.abs(x - DAIS.x) < 4.6 && z > DAIS.z - 5.4 && z < DAIS.z - 1.6) && // his dancers
    !(Math.abs(x - DAIS.x) < THRONE.tower.w / 2 + 0.5 && Math.abs(z - THRONE.tower.z) < 1) && // the tower
    !(Math.abs(x) < 1.7 && z > DAIS.z) && // his lane in
    meshy.spots.every((m) => Math.hypot(x - m.x, z - m.z) > 1.1) && // Meshy's people
    kept.every(([a, b]) => Math.hypot(x - a, z - b) > 1.2);
  for (let i = 0; i < 4000 && crowd.length < want; i++) {
    const x = FLOOR.x + (hash(i * 2 + 1) - 0.5) * (FLOOR.w - 1.2);
    const z = FLOOR.z + (hash(i * 2 + 2) - 0.5) * (FLOOR.d - 1.2);
    if (!clear(x, z)) continue;
    kept.push([x, z]);
    const k = crowd.length;
    crowd.push(add({ x, z, face: Math.atan2(DAIS.x - x, DAIS.z - z) + (hash(i + 0.5) - 0.5) * 0.9, kind: pick(KINDS, k), seed: k * 1.7 + 3, ...guestOf(k) }));
  }
  add({ x: 5, z: 3, face: -0.5, kind: 'uncle', seed: 9, dress: 'kurta', shirt: 0xf3e6c8, legs: 0xf3ede0, belly: true, hair: 0x9a9a9a });
  add({ x: -5.5, z: 14.5, face: 2.6, kind: 'pushpa', seed: 2, shirt: 0x2a4fa8, legs: 0x3a2f28 });
  add({ x: -7, z: GATE_Z - 5, face: 0.4, kind: 'pushpa', seed: 3, shirt: 0xc81e2c, legs: 0x1c2233 });
  // the dancers on the stage, and the marble ones
  for (let i = 0; i < 4; i++) add({ x: STAGE.x1 - 1.8, z: STAGE.z - 4.5 + i * 3, y: STAGE.h, face: Math.PI / 2, kind: i % 2 ? 'thumka' : 'disco', seed: 7, shirt: 0xff3fa4, legs: 0x101010 });
  for (const dz of [-6.5, 6.5]) add({ x: STAGE.x1 - 3.2, z: STAGE.z + dz, y: STAGE.h + 0.8, face: Math.PI / 2, kind: 'statue', seed: dz > 0 ? 1 : 3, marble: true, scale: 1.15 });
  statueSpots.forEach(([x, z], i) => add({ x, z, y: 1.2, face: Math.atan2(-x, FLOOR.z - z), kind: 'statue', seed: i, marble: true, scale: 1.2 }));
  const DJ = add({ x: dj.lift.position.x - 0.9, z: STAGE.z, y: dj.lift.position.y, face: Math.PI / 2, kind: 'dj', seed: 1, shirt: 0x101010, shades: true });
  // the photographers along the ropes
  for (let i = 0; i < (low ? 6 : 12); i++) {
    const s = i % 2 ? 1 : -1;
    add({ x: s * 3, z: 19.5 + Math.floor(i / 2) * 2.6, face: -s * Math.PI / 2, kind: 'paparazzi', seed: i, hold: 'camera', shirt: 0x1c2233 });
  }
  // the procession going round the floor, as a Telugu street has it: the dappu
  // drummers in front, the puli vesham tigers prowling behind them, painted
  // head to foot, then the theenmaar dancers, towels over their shoulders
  const baraat = [];
  const tigers = low ? 2 : 4;
  const theen = low ? 3 : 6;
  for (let i = 0; i < 2; i++) baraat.push(add({ x: 0, z: 0, y: 0, kind: 'dhol', seed: 5 + i, hold: 'dhol', ...DRUMMER }));
  // and a pair at the gate, drumming everyone in, as the night opened
  if (!meshy.drums) for (const side of [-1, 1]) add({ x: side * 4.8, z: GATE_Z - 2.2, face: side > 0 ? -Math.PI / 2 - 0.5 : Math.PI / 2 + 0.5, kind: 'dhol', seed: 8 + side, hold: 'dhol', ...DRUMMER });
  for (let i = 0; i < tigers; i++) baraat.push(add({ x: 0, z: 0, y: 0, kind: 'tiger', seed: 11 + i * 2.3, tiger: true }));
  for (let i = 0; i < theen; i++) baraat.push(add({ x: 0, z: 0, y: 0, kind: 'theenmaar', seed: 23 + i * 1.9, towel: true, shirt: pick([0xc81e2c, 0x1f6f5c, 0xe8b23a, 0x2a4fa8], i), legs: 0xf2ede2 }));
  food.people.forEach((p, i) => add({ seed: 40 + i, ...p }));
  for (const s of [-1, 1]) add({ x: coupleAt[0] + s * 0.32, z: coupleAt[1], face: s > 0 ? -Math.PI / 2 : Math.PI / 2, kind: 'slow', seed: 2, shirt: s > 0 ? 0xc81e2c : 0x101010 });
  for (const s of [-1, 1]) add({ x: s * 0.32, z: MANSION.front + 3, y: 5.75, face: s > 0 ? -Math.PI / 2 : Math.PI / 2, kind: 'slow', seed: 3, shirt: s > 0 ? 0xff3fa4 : 0xf2ede2 });
  add({ x: proposal.at.x - 1.4, z: proposal.at.z + 0.4, y: 0.62, face: 0, kind: 'wave', seed: 1, hold: 'mic', shirt: 0x7a2f8f });
  for (let i = 0; i < (low ? 3 : 6); i++) add({ x: -34 + (i % 3) * 2.2 - 2.2, z: -28 + Math.floor(i / 3) * 2.4 - 1.2, y: 0.4, face: i, kind: pick(['bhangra', 'disco', 'thumka'], i), seed: 20 + i, ...guestOf(200 + i) });
  for (let i = 0; i < (low ? 4 : 10); i++) {
    const s = i % 2 ? 1 : -1;
    add({ x: s * (11.5 + (i % 3)), z: -14 + Math.floor(i / 2) * 2.5, face: s > 0 ? -Math.PI / 2 : Math.PI / 2, kind: pick(['wave', 'slow', 'disco'], i), seed: 30 + i, ...guestOf(300 + i) });
  }
  await slice();
  // (everyone a Meshy body can be is one, ./herocrowd.js: the hand-made figures keep their rows and shadows)
  const handed = handOver(rows);
  const folk = createFolk(rows, { coarse: low });
  scene.add(folk.group);
  const crowdOf = createHeroCrowd({ folk, rows: handed, near: low ? 0 : 10 }); // (past 10 m the far cut, 3,000 triangles, a body about 130 px tall on an 800 px view)
  scene.add(crowdOf.group);
  const meshyPeople = createPartyMeshy({ scene, spots: meshy.spots, ground: (x, z) => (onFloor(x, z) ? FLOOR_TOP : 0) });
  await slice();
  // the hero: Meshy's model of him (./herofigure.js), the hand-made one until it's in
  const hero = createHeroBody();
  scene.add(hero.group);
  const figure = createHeroFigure();
  scene.add(figure.group);
  const king = crownHero(figure); // (the King: his plate and his crown)
  figure.ready.then((ok) => ok && (hero.group.visible = false));
  const crowdKinds = crowd.map((i) => folk.people[i].kind);

  // the sparks, the paper, the petals, the rain
  const n = (k) => Math.round(2 * k * fxScale); // (twice what it was: the owner wants it everywhere)
  // (every system one of the pool's, two draws between them: ./herofx.js)
  const fxPool = createFxPool();
  const fxOf = (spec) => fxPool.add(spec);
  const makeFx = (spec) => spec;
  move(buildThrone(kit, scene, { dais, fx: fxOf, detail }));
  // (the one light for the party's moments: the boom's, the flames', the
  // strobe's, whichever wants it most this frame, ./fxlight.js; none on low,
  // where they glow and light nothing)
  const wants = createWants();
  const fxLight = new THREE.PointLight(0xffffff, 0, 40, 2);
  if (!low) scene.add(fxLight);
  await slice();
  const rave = buildRave(kit, scene, { detail, fx: fxOf, fire: (what) => fire(what), light: wants.want, time: beamTime });
  // the decorated elephants that walk in beside him, and the festival's dressing (his cut-out, the bulls, the torans, the lanterns)
  await slice();
  const elephants = move(buildElephants(scene, { detail, fx: fxOf, models: true })); // (Meshy's, once in: ./herogen.js)
  await slice();
  const desi = move(buildDesi(kit, scene, { detail, fx: fxOf, models: true }));
  await slice();
  const mela = move(buildMela(kit, scene, { detail, fx: fxOf })); // (the fair at the end of the street: ./granbymela.js)
  await slice();
  const fountains = [];
  for (let z = CARPET_END + 0.5; z < GATE_Z - 1; z += 3) for (const s of [-1, 1]) fountains.push([s * 2.4, 0.1, z]);
  for (const [x, z] of [[-9.6, 0], [9.6, 0], [-9.6, 16.2], [9.6, 16.2], [-10.6, -6.5], [10.6, -6.5], [-10.6, -19.5], [10.6, -19.5]]) fountains.push([x, 0.1, z]);
  const per = low ? 36 : 80;
  fxOf(makeFx({ count: fountains.length * per, kind: 'fountain', shape: 'glow', size: 0.07, from: (i) => fountains[Math.floor(i / per)], color: (i) => (i % 3 ? 0xffd27a : 0xffffff), additive: true, life: 1.1, rate: 5.5, glow: 3, seed: 1 }));
  const pyroAt = Array.from({ length: 6 }, (_, i) => [STAGE.x1 - 0.4, STAGE.h, STAGE.z - 8 + i * 3.2]);
  const pyro = fxOf(makeFx({ count: n(6 * 80), kind: 'fountain', shape: 'glow', size: 0.1, from: (i) => pyroAt[i % 6], color: () => 0xffe8b0, additive: true, life: 1.3, rate: 10, glow: 0, seed: 2 }));
  const co2 = fxOf(makeFx({ count: n(300), kind: 'fountain', shape: 'glow', size: 0.6, from: (i) => [STAGE.x1 - 0.6, STAGE.h, STAGE.z + (i % 2 ? 2.4 : -2.4)], color: () => 0xdfe8ff, additive: true, life: 1.4, rate: 9, glow: 0, seed: 3 }));
  // (paper and petals at about the size they are, a little over: drawn bigger they hung in front of a
  // walker like tiles; ./herofx.js thins them near the eye)
  const CONFETTI = [0xff2fa0, 0xffd23a, 0x2fd0ff, 0x7aff6a, 0xffffff, 0xff6a2a];
  fxOf(makeFx({ count: n(2600), kind: 'fall', shape: 'confetti', size: 0.12, from: () => [FLOOR.x, 0, FLOOR.z], color: (i) => pick(CONFETTI, i), box: [16, 18, 13], rate: 1.1, seed: 4 }));
  // (and over the whole lawn: paper, marigold petals and hearts everywhere, all night)
  fxOf(makeFx({ count: n(2400), kind: 'fall', shape: 'confetti', size: 0.13, from: () => [0, 0, 10], color: (i) => pick(CONFETTI, i + 3), box: [44, 20, 44], rate: 0.9, seed: 17 }));
  fxOf(makeFx({ count: n(1400), kind: 'fall', shape: 'petal', size: 0.14, from: () => [FLOOR.x, 0, FLOOR.z], color: (i) => (i % 3 ? 0xff9a12 : 0xffd21e), box: [18, 16, 16], rate: 1, wind: [0.6, 0, 0.4], seed: 18 }));
  const cannons = [-9, 9].map((dz, k) => fxOf(makeFx({ count: n(700), kind: 'burst', shape: 'confetti', size: 0.15, from: () => [STAGE.x1 - 0.8, STAGE.h + 2, STAGE.z + dz], color: (i) => pick(CONFETTI, i + k), dir: [1, 1.1, -dz * 0.04], rate: 14, life: 7, seed: 5 + k })));
  fxOf(makeFx({ count: n(1200), kind: 'fall', shape: 'petal', size: 0.12, from: () => [0, 0, 30], color: (i) => (i % 4 ? 0xd8102e : 0xff7aa0), box: [4.5, 9, 13], rate: 1.2, wind: [0, 0, 2.2], seed: 6 }));
  fxOf(makeFx({ count: n(320), kind: 'fall', shape: 'petal', size: 0.12, from: () => [proposal.at.x, 0, proposal.at.z], color: (i) => (i % 3 ? 0xd8102e : 0xff9ab8), box: [4, 9, 4], rate: 1, seed: 7 }));
  fxOf(makeFx({ count: n(1100), kind: 'fall', shape: 'streak', size: 0.22, from: () => [-34, 0.4, -28], color: () => 0x9ad8ff, box: [4.5, 6, 4.5], rate: 9, seed: 8 }));
  fxOf(makeFx({ count: n(300), kind: 'fall', shape: 'streak', size: 0.2, from: () => [bench.rainAt[0], 0, bench.rainAt[2]], color: () => 0x9ad8ff, box: [2.2, 5.6, 1.6], rate: 8, seed: 9 }));
  fxOf(makeFx({ count: n(700), kind: 'rise', shape: 'heart', size: 0.4, from: () => [4, 0, 12], color: (i) => (i % 3 ? 0xff3a6a : 0xff9ab8), box: [40, 18, 40], rate: 0.8, seed: 10 }));
  fxOf(makeFx({ count: n(1800), kind: 'fireworks', shape: 'sparkle', size: 0.5, from: () => [0, 16, MANSION.front - 12], color: () => 0xffffff, additive: true, box: [36, 16, 14], life: 2.8, rate: 9, groups: 6, glow: 2.2, seed: 11 }));
  const glitter = fxOf(makeFx({ count: n(1200), kind: 'burst', shape: 'sparkle', size: 0.28, from: () => [DAIS.x, 1.6, DAIS.z], color: (i) => (i % 2 ? 0xffd86a : 0xe0e8ff), dir: [0, 1, 0], additive: true, rate: 11, life: 4.5, glow: 2.5, seed: 12 }));
  const poppers = [0, 1, 2].map((k) => fxOf(makeFx({ count: n(400), kind: 'burst', shape: 'confetti', size: 0.13, from: () => [0, 0, 0], color: (i) => pick(CONFETTI, i + k * 2), dir: [0, 1, 0.2], rate: 9, life: 3.5, seed: 13 + k })));
  // (the rockets the rail sets off: over the lawn here, and over the mela too)
  const rockets = [0, 1, 2].map((k) => fxOf(makeFx({ count: n(300), kind: 'burst', shape: 'sparkle', size: 0.55, from: () => [0, 0, 0], color: (i) => pick(CONFETTI, i + k), dir: [0, 0.15, 0], additive: true, rate: 11, life: 3, glow: 2.4, seed: 44 + k })));
  const blast = fxOf(makeFx({ count: n(1000), kind: 'burst', shape: 'glow', size: 1.1, from: () => [0, 0, 0], color: (i) => (i % 3 ? 0xff7a1e : 0xffd23a), dir: [0, 1, 0], additive: true, rate: 12, life: 1.8, glow: 3, seed: 16 }));
  fxOf(makeFx({ count: n(80), kind: 'rise', shape: 'glow', size: 0.5, from: () => [food.tawa.x, food.tawa.y, food.tawa.z], color: () => 0x8a8a8a, box: [0.4, 2.2, 0.4], rate: 0.8, glow: 0.4, seed: 17 }));
  fxOf(makeFx({ count: n(30), kind: 'rise', shape: 'glow', size: 0.32, from: () => [food.urn.x, food.urn.y, food.urn.z], color: () => 0x9a9a9a, box: [0.15, 1.2, 0.15], rate: 0.6, glow: 0.3, seed: 18 }));
  const flash = { intensity: 0, hex: 0xffa040, at: [0, 3, 0], distance: 40, decay: 2 };
  const shock = new THREE.Mesh(kit.keep(new THREE.RingGeometry(0.8, 1, 48).rotateX(-Math.PI / 2)), kit.keep(new THREE.MeshBasicMaterial({ color: 0xffc070, toneMapped: false, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })));
  scene.add(shock);
  // the photographers’ flashes
  const flashTex = kit.keep(paint(64, 64, (g) => {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.3, 'rgba(220,235,255,0.6)');
    r.addColorStop(1, 'rgba(200,220,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
  }));
  const flashes = folk.people
    .filter((p) => p.hold === 'camera')
    .map((p) => {
      const sp = new THREE.Sprite(kit.keep(new THREE.SpriteMaterial({ map: flashTex, color: 0xffffff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })));
      sp.material.color.setScalar(4);
      sp.position.set(p.x + Math.sin(p.face) * 0.5, 1.7, p.z + Math.cos(p.face) * 0.5);
      sp.scale.setScalar(1.6);
      scene.add(sp);
      return { sp, next: Math.random() * 2, on: 0 };
    });

  await slice();
  fxPool.build(scene);
  await slice();
  const propsWorn = dressProps(kit, { detail }); // (what's seen close on foot: ./herosurfaces.js)
  kit.build(scene);
  scene.traverse((o) => o.isMesh && dais.includes(o.material) && (o.receiveShadow = !low));
  const ready = Promise.all([mansion.ready, crowdOf.ready, groundWorn, propsWorn]).catch(() => {});

  progress?.(1);

  // ---- what happens, and when ----
  let now = 0;
  let revealed = false;
  let mob = 0; // seconds of the flash mob left
  let calm = reduced; // no flashing: reduced motion, or the party's own switch (setCalm)
  let crowdNow = null; // what the floor's doing together, if anything
  let blockbusterOn = 0;
  let djUp = 0;
  const heroAt = { x: 0, z: 28, y: 0, face: Math.PI, kind: 'walk', walk: 0 };
  const fire = (what, at = now) => {
    if (what === 'confetti') cannons.forEach((c) => c.fire(at));
    else if (what === 'glitter') glitter.fire(at);
    else if (what === 'poppers') {
      poppers.forEach((p, k) => {
        p.points.position.set(FLOOR.x + (Math.random() - 0.5) * 30, 0.8, FLOOR.z + (Math.random() - 0.5) * 26 - k * 2);
        p.fire(at + k * 0.25);
      });
    } else if (what === 'boom') {
      const x = (Math.random() - 0.5) * 50;
      const z = 18 + Math.random() * 20 * (Math.random() < 0.5 ? -1 : 1);
      blast.points.position.set(x, 0.5, z);
      blast.fire(at);
      flash.at = [x, 3, z];
      shock.position.set(x, 0.3, z);
      shock.userData.at = at;
    } else if (what === 'flashmob') mob = 12;
    else if (what === 'rockets')
      rockets.forEach((r, k) => {
        r.points.position.set((Math.random() - 0.5) * 60, 26 + Math.random() * 10, 8 + (Math.random() - 0.5) * 40);
        r.fire(at + k * 0.5);
      });
    mela.fire(what, at);
  };

  const head = new THREE.Vector3();
  const pos = new THREE.Vector3();
  const look = new THREE.Vector3();
  const heroZ = (u) => lerp(24.5, CARPET_END, ease(Math.min(1, u / 0.6)));
  // the reveal: off the end of the carpet and up onto the dais, then round to face the party
  const onDais = (u) => {
    const k = ease(Math.min(1, u * 1.4));
    const turn = ease(Math.min(1, Math.max(0, (u - 0.72) / 0.2)));
    const z = lerp(CARPET_END, DAIS.z, k);
    return { z, y: onFloor(0, z) ? lerp(FLOOR_TOP, DAIS.y, Math.min(1, Math.max(0, (k - 0.8) / 0.2))) : 0, face: Math.PI * (1 - turn), walking: k < 1 };
  };
  const craneMid = new THREE.Vector3(10, 6, 22);
  const partyLook = new THREE.Vector3(...PARTY_VIEW.target);
  const craneEnd = partyLook.clone().add(new THREE.Vector3(0, Math.sin(PARTY_VIEW.pitch) * PARTY_VIEW.dist, Math.cos(PARTY_VIEW.pitch) * PARTY_VIEW.dist));
  // the entry’s camera: low in front of him as he walks, round him as his name comes up, then up and away
  const shot = (cue) => {
    const u = cue.phase === 'slowmo' ? cue.u : cue.phase === 'boom' ? 0 : 1;
    const z = heroZ(u);
    head.set(0, 1.6, z);
    if (cue.phase === 'reveal' || cue.phase === 'party') {
      // (a crane: from where the slow motion left off, out to his right and up, over the gate; he walks away from it)
      const k = ease(cue.phase === 'party' ? 1 : cue.u);
      const h = onDais(cue.phase === 'party' ? 1 : cue.u);
      head.set(0, 1.6 + h.y, h.z);
      const a = Math.sin(0.6) * 2.3;
      const b = CARPET_END - Math.cos(0.6) * 2.3;
      const m = 2 * k * (1 - k);
      pos.set((1 - k) ** 2 * a + m * craneMid.x + k * k * craneEnd.x, (1 - k) ** 2 * 1.55 + m * craneMid.y + k * k * craneEnd.y, (1 - k) ** 2 * b + m * craneMid.z + k * k * craneEnd.z);
      look.lerpVectors(head, partyLook, ease(k));
      return { pos, look, fov: lerp(30, 50, k) };
    }
    if (u < 0.55) {
      const k = u / 0.55;
      pos.set(0.9 - k * 0.6, 0.5 + k * 0.2, z - 4.2 - k * 0.8);
      look.set(0, 1.45 + k * 0.15, z);
      return { pos, look, fov: 42 };
    }
    const k = ease((u - 0.55) / 0.45);
    const a = lerp(-0.5, 0.6, k);
    const r = lerp(2.8, 2.3, k);
    pos.set(Math.sin(a) * r, 1.55, z - Math.cos(a) * r);
    look.copy(head);
    return { pos, look, fov: lerp(38, 30, k) };
  };

  const heroLook = new THREE.Vector3();
  const update = (dt, t, cue, beat) => {
    now = t;
    for (const m of movers) m.update(dt, t, cue, beat);
    const fu = floorMat.uniforms;
    fu.time.value = t;
    if (beat) {
      fu.hit.value = beat.hit;
      fu.phase.value = beat.phase;
      fu.beatN.value = Math.floor(beat.beat);
      fu.bar.value = beat.bar;
      fu.mode.value = { groove: 0, build: 1, drop: 2, break: 3 }[beat.section];
      fu.u.value = beat.u;
      rave.update(dt, t, beat, calm);
    }
    fxPool.update(t);
    // the hero: in from the gate in slow motion, the hand under the chin, then up onto his dais
    if (cue && cue.phase !== 'party') {
      const u = cue.phase === 'slowmo' ? cue.u : cue.phase === 'reveal' ? 1 : 0;
      const z = heroZ(u);
      heroAt.walk = 24.5 - z;
      heroAt.kind = u < 0.6 ? 'walk' : 'pushpa';
      Object.assign(heroAt, { x: 0, y: 0, z, face: Math.PI });
      if (cue.phase === 'reveal') {
        const h = onDais(cue.u);
        Object.assign(heroAt, { z: h.z, y: h.y, face: h.face, kind: h.walking ? 'walk' : 'disco', walk: 7 + (CARPET_END - h.z) });
      }
      // the reveal: the neon comes on, the DJ comes up, the cannons go off
      if (cue.phase === 'reveal' && !revealed) {
        revealed = true;
        fire('confetti', t + 0.6);
        djUp = 0.001;
      }
      if (cue.phase !== 'reveal') revealed = false;
    } else if (cue?.phase === 'party' && heroAt.kind !== 'pushpa' && heroAt.kind !== 'disco') Object.assign(heroAt, { kind: 'disco' });
    if (cue?.phase === 'party' || cue?.phase === 'reveal') {
      // (a new dance every eight bars, and the Pushpa swipe right on a drop)
      const turn = beat ? (beat.section === 'drop' && beat.bar - Math.floor(beat.bar / 8) * 8 < 2) || Math.floor(beat.bar / 8) % 2 : Math.floor(t / 7.5) % 2;
      if (cue.phase === 'party') heroAt.kind = turn ? 'pushpa' : 'disco';
      const party = cue.phase === 'party';
      folk.put(HERO, { x: heroAt.x, z: party ? DAIS.z : heroAt.z, y: party ? DAIS.y : heroAt.y, face: party ? 0 : heroAt.face, kind: heroAt.kind, walkT: heroAt.kind === 'walk' ? heroAt.walk : undefined });
    } else folk.put(HERO, { x: heroAt.x, z: heroAt.z, y: 0, face: heroAt.face, kind: heroAt.kind, walkT: heroAt.kind === 'walk' ? heroAt.walk : undefined });
    if (revealed || cue?.phase === 'party') blockbusterOn = Math.min(1, blockbusterOn + dt * 1.2);
    else blockbusterOn = 0;
    // (a neon tube coming on flickers before it holds)
    const flick = blockbusterOn < 1 ? (Math.sin(t * 60) > 0.2 ? 1 : 0.15) * blockbusterOn : 1;
    blockbuster.material.color.setScalar(0.1 + flick * 2.8);
    if (djUp > 0) djUp = Math.min(1, djUp + dt * 0.35);
    if (cue?.phase === 'party') djUp = 1;
    dj.lift.position.y = lerp(dj.base, STAGE.h, ease(djUp));
    folk.put(DJ, { y: dj.lift.position.y + 1.1 });
    co2.uniforms.glow.value = djUp > 0 && djUp < 1 ? 1.2 : 0;
    pyro.uniforms.glow.value = cue?.phase === 'reveal' ? 3 : 0;
    // the procession goes round
    baraat.forEach((i, k) => {
      const a = t * 0.07 - k * 0.075;
      const x = FLOOR.x + Math.cos(a) * 13.5;
      const z = FLOOR.z + Math.sin(a) * 12.5;
      folk.put(i, { x, z, face: Math.atan2(-Math.sin(a) * 13.5, Math.cos(a) * 12.5), walkT: folk.people[i].kind === 'dhol' ? t : undefined });
    });
    // the flash mob: everyone on the floor in step, then back to their own;
    // and the floor with the music: hands up through a build, everyone
    // jumping through a drop's first four bars
    const into = beat && beat.section === 'drop' ? Math.round(beat.u * 16) : 99;
    const want = mob > 0 ? 'mob' : beat?.section === 'build' && beat.u > 0.4 ? 'handsup' : into < 4 ? 'jump' : null;
    if (mob > 0) mob -= dt;
    if (want !== crowdNow) {
      crowdNow = want;
      if (want === 'mob') for (const i of crowd) folk.put(i, { kind: 'bolly', seed: 4 });
      else if (want) for (const i of crowd) folk.put(i, { kind: want });
      else crowd.forEach((i, k) => folk.put(i, { kind: crowdKinds[k], seed: k * 1.7 + 3 }));
    }
    // (the dancers' time is the music's: a dance's beat is the song's beat)
    const danceT = beat ? (beat.beat * 60) / BPM : t;
    folk.update(danceT);
    crowdOf.update(danceT);
    if (hero.group.visible) hero.update(folk.people[HERO], t);
    // what he looks at: down the lens as he comes in, while it's in front of him; at the party, round the crowd
    const me = folk.people[HERO];
    if (cue && cue.phase !== 'party') heroLook.copy(shot(cue).pos);
    else heroLook.set(Math.sin(t * 0.21) * 7, 1.6, me.z + 7 + Math.cos(t * 0.13) * 2);
    const ahead = (heroLook.x - me.x) * Math.sin(me.face ?? 0) + (heroLook.z - me.z) * Math.cos(me.face ?? 0);
    me.look = ahead > 0.5 ? heroLook : null;
    figure.update(me, t, dt);
    meshyPeople.update(dt, beat);
    // the beams sweep, the searchlights cross
    beamTime.value = t;
    // (the stage's beams snap to a new place on every beat, crossing on the off ones; the searchlights swing harder in a drop)
    const step = beat ? Math.floor(beat.beat) : Math.floor(t * 2.1);
    const snap = 1 - Math.exp(-dt * (beat?.section === 'drop' ? 22 : 12));
    beams.forEach((b, i) => {
      const r = Math.sin((step + 1) * 12.9898 + i * 78.233) * 43758.5453;
      const k = r - Math.floor(r);
      const x = step % 2 ? (i % 2 ? 0.55 : -0.55) : (k - 0.5) * 1.2;
      const z = Math.PI * 0.75 + (step % 4 < 2 ? (i - 2.5) * 0.12 : (k - 0.5) * 0.8);
      b.rotation.x += (x - b.rotation.x) * snap;
      b.rotation.z += (z - b.rotation.z) * snap;
    });
    const swing = beat?.section === 'drop' ? 3 : 1;
    search.forEach((s, i) => s.aim((i ? -1 : 1) * (Math.PI / 2 + Math.sin(t * 0.21 * swing + i * 2) * 0.75), 0.34 + Math.sin(t * 0.3 * swing + i) * 0.14));
    // the floor's own lights: a new colour each bar (each beat in a drop), kicked on the beat
    const hue = beat ? ((beat.bar * 0.137 + (beat.section === 'drop' ? Math.floor(beat.beat) * 0.31 : 0)) % 1 + 1) % 1 : (t * 0.07) % 1;
    floorLights[0].color.setHSL(hue, 1, 0.5);
    floorLights[1].color.setHSL((hue + 0.5) % 1, 1, 0.5);
    if (beat) for (const l of floorLights) l.intensity = 80 + beat.hit * 140 * beat.level;
    for (const f of flashes) {
      f.next -= dt;
      if (f.next <= 0) {
        f.on = 1;
        f.next = 0.4 + Math.random() * 2.2;
      }
      f.on = Math.max(0, f.on - dt * 9);
      f.sp.material.opacity = calm ? f.on * 0.25 : f.on;
    }
    // the boom’s fireball, its light and the ring along the ground
    const since = t - (shock.userData.at ?? -99);
    flash.intensity = since < 1.2 ? (calm ? 245 : 900) * Math.max(0, 1 - since / 1.2) : 0;
    wants.want('boom', flash);
    const loud = wants.loudest();
    fxLight.intensity = loud ? loud.intensity : 0;
    if (loud) {
      fxLight.color.setHex(loud.hex);
      fxLight.position.set(...loud.at);
      fxLight.distance = loud.distance;
      fxLight.decay = loud.decay;
    }
    shock.material.opacity = since < 1 ? 1 - since : 0;
    shock.scale.setScalar(1 + since * 14);
  };

  return {
    scene,
    setCalm: (on) => (calm = Boolean(on) || reduced),
    screen: { mesh: wall, w: WALL.w, h: WALL.h, shown: wallMat, hole: holeMat },
    spots: {
      ...mansion.spots,
      party: { target: new THREE.Vector3(...PARTY_VIEW.target), dist: PARTY_VIEW.dist, yaw: 0, pitch: PARTY_VIEW.pitch },
      floor: { target: new THREE.Vector3(FLOOR.x, 1.6, FLOOR.z), dist: 17, yaw: 0.35, pitch: 0.32 },
      stage: { target: new THREE.Vector3(STAGE.x1 - 4, 6, STAGE.z), dist: 28, yaw: Math.PI / 2, pitch: 0.14 },
      food: { target: new THREE.Vector3(-30.5, 1.6, 25), dist: 8.5, yaw: Math.PI / 2 - 0.3, pitch: 0.2 },
      romance: { target: new THREE.Vector3(proposal.at.x, 2.4, proposal.at.z), dist: 16, yaw: 0.2, pitch: 0.18 },
      rain: { target: new THREE.Vector3(-36, 2.4, -22), dist: 20, yaw: 1.0, pitch: 0.22 },
      mela: mela.spot,
    },
    tiffin,
    portal: mansion.portal,
    portalAt: mansion.portalAt,
    // the guests who stay where they stand, for the walk to go round ([x, z])
    standing: rows.filter((r, i) => i !== HERO && !baraat.includes(i) && !(r.y > 0.3)).map((r) => [r.x, r.z]),
    setPower: mansion.setPower,
    ready,
    shot,
    fire,
    update,
    // (what's strung near the eye, rounder: herokit's near())
    near: (eye) => {
      kit.near(eye);
      elephants.near(eye);
    },
    setView(px) {
      fxPool.setView(px);
      lights.setView(px);
    },
    dispose() {
      folk.dispose();
      crowdOf.dispose();
      meshyPeople.dispose();
      hero.dispose();
      figure.dispose();
      king.dispose();
      grounds.dispose();
      horizon.dispose();
      facade.dispose();
      lights.dispose();
      tiffin.dispose();
      for (const s of search) s.dispose();
      fxPool.dispose();
      rave.dispose();
      elephants.dispose();
      desi.dispose();
      mela.dispose();
      kit.dispose();
      scene.traverse((o) => {
        if (o.isInstancedMesh) o.dispose();
      });
    },
  };
}
