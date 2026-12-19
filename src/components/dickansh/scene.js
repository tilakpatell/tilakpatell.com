// The secret world's 3D, for lib/three/useScene: the gateway (./gateway.js)
// and the universe through it (./universe.js), one camera between them, and
// bloom over both. At the gateway you look round the courtyard (drag, and
// scroll or pinch to come closer) and step through the portal (click it, or
// the page's button). The camera flies into the swirl, the light whites
// out, and you come out over the island, circling it. Click an exhibit (or
// use the page's arrows) and the camera flies to its case; the page shows
// its plaque in full.
//
// The list itself hangs beside the island too (./document.js): point at a
// line and it lights up, click it and the camera flies to its exhibit (or a
// line that's a link opens it).
//
// ctx: { el, exhibits, doc, tribute, photos, onEvent, reduced, onLost, onSlow }. The scene tells
// the page: 'mode' { mode: 'gate' | 'warp' | 'universe' }, 'focus' { index }
// (-1 for none, 'doc' for the list, 'friends', or a terrace: 'towels',
// 'talkies', 'net'), 'hover' { index, line?, stop? } (-1 for none; `line` the
// list's line under the pointer, `stop` the terrace), 'walk' { on, where } (on
// foot, in the picture hall or on the island among the exhibits:
// ./hallwalk.js), 'near' { index } (the exhibit you've walked up to, -1 for
// none), 'look' { taken } (the mouse taken for looking round, or given
// back), 'arrived' (the arrival over the island over, or cut short) and, as it loads, 'load' { step, value } (./loadplan.js's stages,
// for the loading screen; the party's and the Tiffin House's say `of` too). The page calls enter(), leave(), focus(i), readList(), stop(name),
// walk(where: 'talkies' | 'island' | false); and while walking, stick(x, y)
// for a thumb, walker() for where you are and others(list, place) for who else is
// (on the floor named, the hall's if none).
//
// The hero’s entry and the party at Granby Ct are ./herostage.js’s: hero(skip)
// starts the entry (or, skipped, goes straight to the party), and the scene
// then tells the page 'mode' 'hero' and 'party' too, and 'cue' { phase, n,
// title } as the entry goes. party.go(spot), party.fire(what),
// party.skip(), party.hold(on) (the entry waits at its start), party.through()
// (to the island by the gazebo), party.walk(on, at) (on foot round it, the
// scene telling the page 'partywalk' { on }), party.stick(x, y),
// party.jump(down), party.first() and party.where() while walking,
// party.who() and party.others(list) (online: who you walk as, and the rest
// on foot, ./useWalkOnline.js), party.swap() and party.rewear() (the next of
// your ship's two and yourself, and yourself in a new look: ./crew.js),
// party.music({ id, synth, time, playing }) (where the music is, for the
// party's beat clock), party.beat() (that clock now), party.tiffin's peek(),
// act(id, value), back() and thumb(dishId) (the Tiffin House, ./tiffin/run.js) and party.calm(on)
// (no flashing), and
// partyScreen(fn) for the video wall, as onScreen does for the hall’s.
//
// And the hall's seats: 'seat' { offer, sat } (the seat you could sit in from
// where you stand, and the one you're in: each a seat's name, or null), with
// sit(), stand() and shift(dc, dr) for the page to call.
//
// The canvas is see-through in one place only: the hall's screen while a
// video is on (./talkies.js cuts it out), so the page's player, laid under
// the canvas, shows through it and whoever stands in front of the screen is
// still in front of the picture.

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { FXAAPass } from 'three/examples/jsm/postprocessing/FXAAPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { HouseBloomPass } from '../../lib/three/bloomPass';
import { createRenderer, precompile, precompilePasses } from '../../lib/three/renderer';
import { nextFrame, prepareScene } from '../../lib/three/gpuWork';
import { letGo } from '../../runtime/look';
import { build as buildGateway } from './gateway';
import { build as buildUniverse } from './universe';
import { createHallWalk } from './hallwalk';
import { createHeroStage } from './herostage';
import { budget, device } from '../../lib/device';
import { exhibitNear } from './island';
import { PLANS, crossing, worldPlan } from './routes';
import { teluguReady } from './signs';
import { createFiltering } from './filtering';
import { ARRIVE, SWAP, arrivalAt, crossingAt, skipTo, veil as veilOver } from './crossing';
import { frameTime, share } from './pacing';

const BLOOM = 0.32; // the glow's strength, only over what's brighter than white
const BLOOM_MAX_SIDE = 640; // pixels in the largest blur target
const FOV = 50;
// The depth planes for where the eye is, [near, far] in metres: as far as the
// place's sky (the gate's at 500, the island's nebula at 800, the party's at
// 900 from a camera that walks to the mela, 250 m down the street) and as near
// as the eye ever comes to something. A near plane of 0.1 everywhere spent the
// depth buffer's precision on the first metre: coplanar floors, decals and the
// LED floor fought for it in the distance, and crawled as the camera moved.
// (a 24-bit buffer's step at distance z is about z² / (near × 2²⁴): 0.25 is
// two and a half times finer than 0.1 everywhere past it)
export const PLANES = Object.freeze({
  gate: [0.25, 600], // (the orbit 8 m at least from the gopuram; the crossing stops 0.9 m short of the swirl)
  orbit: [0.25, 1000], // (the island's circle and its tour: a pose stands 2 m or more off what it shows)
  foot: [0.1, 1000], // (on foot on the island, its stations and the picture hall: up to its walls and seats)
  party: [0.3, 1400], // (the party's overview, 4 m at least from what it circles, and the entry's shots)
  partyFoot: [0.15, 1400], // (on foot at the party, up to its walls)
  station: [0.03, 150], // (sat at a table or at a station in the Tiffin House: its bins and plates within a hand)
});
const VIEWS = {
  // (from the same eye, 5.8 m up, aimed a little higher: the whole gopuram stands under the title with dusk between)
  gate: { target: new THREE.Vector3(0, 4.6, 0), yaw: 0, pitch: 0.055, dist: 22, yawMax: 1.05, pitchMin: 0.0, pitchMax: 0.55, distMin: 8, distMax: 36 },
  universe: { target: new THREE.Vector3(0, 2.2, 0), yaw: 0.6, pitch: 0.34, dist: 50, yawMax: Infinity, pitchMin: 0.04, pitchMax: 1.25, distMin: 6, distMax: 95 },
};
const angleTo = (from, to) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from));

class WorldBloomPass extends HouseBloomPass {
  side = BLOOM_MAX_SIDE;
  setSize(w, h) {
    // three's pass (the house's is it) halves these dimensions for its first blur level.
    const scale = Math.min(1, (2 * this.side) / Math.max(w, h));
    super.setSize(Math.max(1, w * scale), Math.max(1, h * scale));
  }
}

export async function create(canvas, ctx) {
  // (slow frames: the dear things given back first, the glow's size, then the shadows,
  // then the glow, before the watchdog takes any sharpness: `shed`, below)
  const gl = createRenderer(canvas, { alpha: true, ratio: 2, toneMapping: THREE.ACESFilmicToneMapping, exposure: 0.88, onLost: ctx.onLost, onSlow: ctx.onSlow, shed: () => shed(), guard: { invalidate: ctx.invalidate } });
  const { renderer } = gl;
  renderer.setClearColor(0x000000, 1); // (solid everywhere the screen's cut-out isn't)
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false;
  let onEvent = ctx.onEvent ?? (() => {});
  const tell = (e) => onEvent(e);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const env = pmrem.fromScene(room, 0.04).texture;
  room.dispose?.();
  // (what's seen through the portal: the crowd at the jathara)
  const still = new THREE.TextureLoader().load('/dickansh/stills/pushpa-03.webp');
  still.colorSpace = THREE.SRGBColorSpace;

  // (the signs are painted in Telugu: its face first, or at most a moment's wait for it)
  // Each stage is told to the page's loading screen as it starts (./loadplan.js), with a frame
  // between so the screen says so before the build that holds the page.
  const loadStep = (step, value = 0) => tell({ type: 'load', step, value });
  // (a frame, then a task: the screen is painted by then, not just about to be)
  const painted = () => nextFrame().then(() => new Promise((done) => setTimeout(done, 0)));
  loadStep('face');
  await teluguReady();
  loadStep('gate');
  await painted();
  const gate = buildGateway({ renderer, still });
  loadStep('universe');
  await painted();
  const uni = buildUniverse({ renderer, exhibits: ctx.exhibits ?? [], doc: ctx.doc, tribute: ctx.tribute });
  // the models and pictures the gate waits for, counted as three's loaders fetch them (the island's
  // too, so the share only rises once the gate is in: the screen's bar never goes back)
  const manager = THREE.DefaultLoadingManager;
  const before = manager.onProgress;
  const counting = (url, loaded, total) => {
    before?.(url, loaded, total);
    if (total) loadStep('assets', loaded / total);
  };
  manager.onProgress = counting;
  const counted = () => manager.onProgress === counting && (manager.onProgress = before);
  loadStep('assets');
  gate.ready.finally(() => {
    counted();
    loadStep('assets', 1);
  });
  if (ctx.photos) uni.setPhotos(ctx.photos);
  // (the crossing's veil and streaks, over both: ./crossing.js)
  const over = veilOver([gate.scene, uni.scene]);
  gate.scene.environment = env;
  gate.scene.environmentIntensity = 0.45;
  uni.scene.environment = env;
  uni.scene.environmentIntensity = 0.7;

  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 2000);
  const walk = createHallWalk({ hall: uni.hall, camera, scene: uni.scene, reduced: Boolean(ctx.reduced), onSeat: ({ offer, sat }) => tell({ type: 'seat', offer: offer?.name ?? null, sat: sat?.name ?? null }) });
  const count = (ctx.exhibits ?? []).length;
  // the island's own floor, walked among the exhibits (the hall's is the walk's own)
  // (less of the walk's plain light out here: the island has a sky's worth of its own)
  const island = { name: 'island', group: uni.ground, plan: worldPlan(count), fill: 0.1 };
  // the stations under the rim, each walked in its own metres (the hall, the
  // walk's own, is null) and reached by its stair from the island (./routes.js)
  const floors = { island, talkies: null, towels: { name: 'towels', group: uni.area('towels'), plan: PLANS.towels, fill: 0.3 }, net: { name: 'net', group: uni.area('net'), plan: PLANS.net, fill: 0.3 } };
  let near = -1; // the exhibit walked up to
  const stage = createHeroStage({
    renderer,
    camera,
    env,
    detail: device().detail,
    reduced: Boolean(ctx.reduced),
    tell,
    target: () => composer.readBuffer, // (the composer's, made below: asked for only once the party is)
    // (the party drawn once through the passes, out of sight, at the party's planes, before the boom
    // shows it: lib/three/gpuWork warmDraw; the scene in front put back for the next frame)
    warm: (s) => {
      const was = pass.scene;
      const near = [camera.near, camera.far];
      pass.scene = s;
      planes(PLANES.party);
      try {
        composer.render(0);
      } finally {
        pass.scene = was;
        planes(near);
      }
    },
    onMode: (m) => {
      mode = m;
      tell({ type: 'mode', mode });
    },
  });
  let partyScreen = null;
  // (drawn into a multisampled target: the canvas's own smoothing never reaches a frame drawn
  // through the passes, and without it every edge was a stair. Four samples, two where the
  // pixels drawn are fine (1.75 a screen pixel and over), none on a tier that has none to give)
  const smooth = () => Math.min(budget().samples ?? 0, gl.ratio >= 1.75 ? 2 : 4);
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: smooth() }));
  const pass = new RenderPass(gate.scene, camera);
  const bloom = new WorldBloomPass(new THREE.Vector2(256, 256), BLOOM, 0.4, 1.4);
  const output = new OutputPass();
  composer.addPass(pass);
  composer.addPass(bloom);
  // (the low tier has no glow to spare: lib/device's budget gives it none, and the passes are a dozen draws over the screen)
  bloom.enabled = budget().bloom > 0;
  composer.addPass(output);
  // (where nothing is multisampled, low's tier and a visitor who turned it off: FXAA over
  // the finished frame, or every edge and thin line crawled as the camera moved. Its blend
  // across a pixel at half strength: at full it greyed the island's gold inlay and softened
  // the plaques' words, and SMAA's three passes popped more pixels, measured
  // (docs/superpowers/evidence/dickansh/frames-2026-12-09.md). After the output pass, on the
  // tone-mapped sRGB frame, as FXAA reads its edges)
  const fxaa = new FXAAPass();
  fxaa.material.fragmentShader = fxaa.material.fragmentShader.replace('_SubpixelBlending = 1.0', '_SubpixelBlending = 0.5');
  composer.addPass(fxaa);
  fxaa.enabled = smooth() === 0;
  composer.setPixelRatio(1); // size the compositor from the actual drawing buffer
  const drawn = new THREE.Vector2();
  const sizePost = () => {
    const n = smooth();
    for (const t of [composer.renderTarget1, composer.renderTarget2]) {
      if (t.samples === n) continue;
      t.samples = n;
      t.dispose(); // (made again with its new samples when next drawn into)
    }
    fxaa.enabled = n === 0;
    const { x, y } = renderer.getDrawingBufferSize(drawn);
    composer.setSize(x, y);
  };
  let ratio = gl.ratio;
  const ratio0 = gl.ratio;
  let held = false; // (the sharpness held for the QA scripts: `hold`)
  // (every texture in the scene filtered to the world's rule, ./filtering.js: swept again
  // whenever the chip takes a new texture, or the scene drawn changes)
  const filtering = createFiltering(renderer);
  let swept = { scene: null, textures: -1 };
  const sweep = () => {
    const n = renderer.info.memory.textures;
    if (swept.scene === pass.scene && swept.textures === n) return;
    swept = { scene: pass.scene, textures: n };
    filtering.sweep(pass.scene);
  };
  const planes = ([n, f]) => {
    if (camera.near === n && camera.far === f) return;
    camera.near = n;
    camera.far = f;
    camera.updateProjectionMatrix();
  };

  // the camera: an orbit round a target, every part eased toward its goal
  let mode = 'gate';
  let view = VIEWS.gate;
  const cam = { yaw: 0.55, pitch: 0.32, dist: 48, target: view.target.clone() };
  const goal = { yaw: view.yaw, pitch: view.pitch, dist: view.dist, target: view.target.clone() };
  let warp = null; // { t, from, fov }
  let arrive = 0;
  // an arrival cut short (walking off, or a snap) takes its veil with it: only
  // the arrival's own clock lowers the veil, so else its last frame stays up
  const settle = () => {
    if (arrive > 0) tell({ type: 'arrived' });
    arrive = 0;
    over.set({});
  };
  let focused = -1;
  // the hall's screen, as the page sees it (for a video laid over it)
  let onScreen = null;
  let seen = false;
  const corner = new THREE.Vector3();
  const screenQuad = () => {
    const { mesh, w, h } = uni.screen;
    const out = [];
    mesh.updateWorldMatrix(true, false);
    camera.updateMatrixWorld();
    const cw = el.clientWidth;
    const ch = el.clientHeight;
    for (const [sx, sy] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) {
      corner.set((sx * w) / 2, (sy * h) / 2, 0).applyMatrix4(mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
      // (a corner behind the eyes, or the screen seen from its back: no picture)
      if (corner.z > -0.2) return null;
      corner.applyMatrix4(camera.projectionMatrix);
      out.push((corner.x * 0.5 + 0.5) * cw, (0.5 - corner.y * 0.5) * ch);
    }
    const facing = (out[2] - out[0]) * (out[7] - out[1]) - (out[6] - out[0]) * (out[3] - out[1]);
    return facing > 0 ? out : null;
  };
  let idle = 0;
  let seenWall = false;
  const setView = (v, from) => {
    view = v;
    Object.assign(cam, from);
    cam.target = from.target.clone();
    Object.assign(goal, { yaw: v.yaw, pitch: v.pitch, dist: v.dist, target: v.target.clone() });
  };
  // the orbit a share `k` of the way to its goal (./pacing.js's share: exact in time)
  const ease = (k) => {
    cam.yaw += (goal.yaw - cam.yaw) * k;
    cam.pitch += (goal.pitch - cam.pitch) * k;
    cam.dist += (goal.dist - cam.dist) * k;
    cam.target.lerp(goal.target, k);
  };
  const toward = new THREE.Vector3(); // (the crossing's, made once: no garbage a frame)
  // the arrival's veil and view, `wall` seconds on
  const arriving = (wall, t) => {
    arrive = Math.max(0, arrive - wall);
    const a = arrivalAt(1 - arrive / ARRIVE, Boolean(ctx.reduced));
    camera.fov = a.fov;
    camera.updateProjectionMatrix();
    bloom.strength = BLOOM + a.veil * 1.2;
    over.set({ ...a, time: t, aspect: camera.aspect });
    if (arrive === 0) {
      over.set({});
      tell({ type: 'arrived' }); // (the page goes on to a place asked for on the way: on the scene's clock, not its own)
    }
  };
  const place = () => {
    const cp = Math.cos(cam.pitch);
    camera.position.set(cam.target.x + Math.sin(cam.yaw) * cp * cam.dist, cam.target.y + Math.sin(cam.pitch) * cam.dist, cam.target.z + Math.cos(cam.yaw) * cp * cam.dist);
    camera.lookAt(cam.target);
  };

  // the mouse, taken for looking round while you walk: a click takes it, Esc gives it back
  const taken = () => document.pointerLockElement === el;
  const setNear = (i) => {
    if (i === near) return;
    near = i;
    uni.setHover(i);
    uni.markExhibit(i);
    tell({ type: 'near', index: i });
  };
  // on foot (`where`: in the picture hall, or on the island among the
  // exhibits), or back to the camera's circle
  const setWalk = (where) => {
    const to = where === true ? 'talkies' : where in floors ? where : null;
    if (to === (walk.on ? walk.place : null) || (to && mode !== 'universe')) return;
    if (walk.on) {
      walk.stop();
      setNear(-1);
      if (taken()) letGo(document);
    }
    if (to) {
      // (the camera's own stop for that floor: where it is again when you step off)
      focus(to === 'island' ? -1 : to);
      walk.start(floors[to]);
      settle();
    }
    uni.afoot(Boolean(to));
    camera.fov = to ? walk.fov : FOV;
    camera.updateProjectionMatrix();
    el.style.cursor = '';
    tell({ type: 'walk', on: Boolean(to), where: to });
  };
  const focus = (i) => {
    if (mode !== 'universe') return;
    // (on foot, the floor you're on is where you are: stepping onto one doesn't end the walk)
    if (walk.on && walk.place !== (i === -1 ? 'island' : i)) setWalk(false);
    focused = i;
    // its lines picked out on the list, Word's highlighter yellow
    uni.markExhibit(typeof i === 'number' ? i : -1);
    if (i === -1) {
      goal.target.copy(VIEWS.universe.target);
      goal.dist = VIEWS.universe.dist;
      goal.pitch = VIEWS.universe.pitch;
    } else {
      const p = i === 'doc' ? uni.docPose() : i === 'friends' ? uni.friendsPose() : typeof i === 'string' ? (uni.stopPose(i) ?? uni.exhibitPose(0)) : uni.exhibitPose(i);
      const off = p.camera.clone().sub(p.target);
      goal.target.copy(p.target);
      goal.dist = off.length();
      goal.pitch = Math.asin(off.y / goal.dist);
      goal.yaw = angleTo(cam.yaw, Math.atan2(off.x, off.z));
    }
    tell({ type: 'focus', index: i });
  };

  // on foot, off a stair onto a terrace or off a terrace onto its stair
  const cross = ({ to, at }) => {
    walk.go(floors[to], at);
    setNear(-1);
    focus(to === 'island' ? -1 : to);
    tell({ type: 'walk', on: true, where: to });
  };

  // Enter or a tap while crossing: on to the veil, or the veil away
  const skip = () => {
    // (not the press that started it: that one's heard here too, before a frame has run)
    if (mode === 'warp' && warp) warp.t = warp.t > 0 ? skipTo(warp.t) : warp.t;
    else if (arrive > 0.25 && pass.scene === uni.scene) arrive = 0.25;
    else return false;
    return true;
  };
  const onSkipKey = (e) => e.key === 'Enter' && mode !== 'gate' && skip() && e.preventDefault();
  window.addEventListener('keydown', onSkipKey);
  const enter = () => {
    if (mode !== 'gate') return;
    mode = 'warp';
    warp = { t: 0, from: camera.position.clone(), look: cam.target.clone() };
    tell({ type: 'mode', mode });
  };
  const hero = (skip) => {
    if (mode === 'warp') return;
    setWalk(false);
    focused = -1;
    hover = -1;
    uni.setHover(-1);
    uni.setLineHover(-1);
    el.style.cursor = '';
    stage.start({ skip });
    tell({ type: 'focus', index: -1 });
  };
  // `late`: the seconds the frame that swapped ran past the swap, already lived through on the
  // island's side (the arrival's clock and its settle on, so 30 frames a second land where 144 do)
  const arriveInUniverse = (late = 0) => {
    stage.stop();
    stage.island(uni.scene);
    mode = 'universe';
    warp = null;
    arrive = Math.max(1e-6, ARRIVE - late);
    pass.scene = uni.scene;
    // (the island framed from the first frame: it settles a little, it doesn't fly in)
    setView(VIEWS.universe, { yaw: 0.9, pitch: 0.42, dist: 64, target: VIEWS.universe.target });
    if (late > 0) ease(share(3.2, late));
    focused = -1;
    hover = -1;
    tell({ type: 'mode', mode });
    tell({ type: 'focus', index: -1 });
  };
  const leave = () => {
    if (mode !== 'universe' && !stage.on) return;
    stage.stop();
    setWalk(false);
    mode = 'gate';
    focused = -1;
    arrive = 0;
    hover = -1;
    uni.setHover(-1);
    uni.setLineHover(-1);
    el.style.cursor = '';
    pass.scene = gate.scene;
    gate.setPower(0);
    over.set({});
    camera.fov = 50;
    camera.updateProjectionMatrix();
    setView(VIEWS.gate, { yaw: 0, pitch: 0.05, dist: 3, target: VIEWS.gate.target });
    tell({ type: 'mode', mode });
    tell({ type: 'focus', index: -1 });
  };

  // pointer: drag to look, click to pick, wheel or pinch to come closer
  const el = ctx.el;
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const pointers = new Map();
  let down = null;
  let pinch = 0;
  let hover = -1;
  // what's under the pointer: at the gate, the portal (0) or nothing (-1);
  // in the universe { index: an exhibit's, or -1, line: the list's line, or null }
  const pick = (e) => {
    const box = el.getBoundingClientRect();
    ndc.set(((e.clientX - box.left) / box.width) * 2 - 1, -((e.clientY - box.top) / box.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (mode === 'gate') return ray.intersectObject(gate.portal, false).length ? 0 : -1;
    if (mode !== 'universe') return { index: -1, line: null };
    const hit = ray.intersectObjects([...uni.pickables, ...uni.pages, ...uni.friends(), ...uni.stops()], true)[0];
    if (!hit) return { index: -1, line: null };
    if (hit.object.userData.friend) return { index: -1, line: null, friend: true };
    if (hit.object.userData.stop) return { index: -1, line: null, stop: hit.object.userData.stop };
    if (hit.object.userData.exhibit !== undefined) return { index: hit.object.userData.exhibit, line: null };
    return { index: -1, line: uni.lineAt(hit) };
  };
  const same = (a, b) => (typeof a === 'number' ? a === b : a?.index === b?.index && a?.line?.i === b?.line?.i && Boolean(a?.friend) === Boolean(b?.friend) && a?.stop === b?.stop);
  const onDown = (e) => {
    if (skip()) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) down = { x: e.clientX, y: e.clientY, moved: 0, carrying: Boolean(stage.on && stage.grab?.(e, el)) };
    if (down?.carrying) el.style.cursor = 'grabbing';
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = Math.hypot(a.x - b.x, a.y - b.y);
    }
    el.setPointerCapture?.(e.pointerId);
    idle = 0;
  };
  const onMove = (e) => {
    const prev = pointers.get(e.pointerId);
    if (prev && pointers.size === 1 && down) {
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      down.moved += Math.abs(dx) + Math.abs(dy);
      if (down.carrying) stage.carry(e, el);
      else if (walk.on) walk.look(dx, dy);
      else if (stage.on) stage.drag(dx, dy);
      else {
        goal.yaw -= dx * 0.0055;
        goal.pitch += dy * 0.004;
      }
      idle = 0;
    } else if (prev && pointers.size === 2) {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch && stage.on) stage.zoom(pinch / d);
      else if (pinch) goal.dist *= pinch / d;
      pinch = d;
      if (down) down.moved = 99;
      return;
    }
    if (prev) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!pointers.size && e.pointerType === 'mouse' && stage.on) {
      const k = stage.pick(e, el);
      el.style.cursor = k === 'bin' ? 'grab' : k ? 'pointer' : '';
    }
    else if (!pointers.size && e.pointerType === 'mouse' && !walk.on) {
      const h = pick(e);
      if (!same(h, hover)) {
        hover = h;
        if (mode === 'gate') {
          el.style.cursor = h >= 0 ? 'pointer' : '';
          tell({ type: 'hover', index: h >= 0 ? 0 : -1 });
        } else {
          el.style.cursor = h.index >= 0 || h.line || h.friend || h.stop ? 'pointer' : '';
          uni.setHover(h.index);
          uni.setLineHover(h.line?.i ?? -1);
          tell({ type: 'hover', index: h.index, line: h.line, friend: Boolean(h.friend), stop: h.stop ?? null });
        }
      }
    }
  };
  const onUp = (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = 0;
    if (down && pointers.size === 0) {
      if (down.carrying) {
        stage.carry(e, el, e.type === 'pointercancel' ? 'cancel' : true);
        el.style.cursor = '';
      }
      else if (down.moved < 8 && stage.on) stage.click(e, el);
      else if (down.moved < 8 && walk.on) {
        // a click with a mouse takes it for looking round; after that, and for a finger, a tap is a handful
        if (e.pointerType === 'mouse' && !taken() && el.requestPointerLock) Promise.resolve(el.requestPointerLock()).catch(() => {});
        else walk.munch();
      } else if (down.moved < 8) {
        const h = pick(e);
        if (mode === 'gate' && h === 0) enter();
        else if (mode === 'universe') {
          // a line of the list: its link, or its exhibit
          if (h.line?.link) window.open(h.line.link, '_blank', 'noopener,noreferrer');
          else if (h.line) focus(h.line.x);
          else if (h.friend) focus('friends');
          else if (h.stop) focus(h.stop);
          else focus(h.index >= 0 ? h.index : focused === 'doc' ? 'doc' : -1);
        }
      }
      down = null;
    }
  };
  const onWheel = (e) => {
    e.preventDefault();
    if (stage.on) return stage.zoom(1 + Math.max(-0.3, Math.min(0.3, e.deltaY * 0.0012)));
    if (walk.on) return;
    goal.dist *= 1 + Math.max(-0.3, Math.min(0.3, e.deltaY * 0.0012));
    idle = 0;
  };
  // (a taken mouse says how far it moved, not where it is)
  const onTakenMove = (e) => walk.on && taken() && walk.look(e.movementX, e.movementY, 0.4);
  const onTaken = () => tell({ type: 'look', taken: taken() });
  el.addEventListener('pointerdown', onDown);
  el.addEventListener('pointermove', onMove);
  el.addEventListener('pointerup', onUp);
  el.addEventListener('pointercancel', onUp);
  el.addEventListener('wheel', onWheel, { passive: false });
  document.addEventListener('mousemove', onTakenMove);
  document.addEventListener('pointerlockchange', onTaken);

  let lowered = false;
  let nudged = 0;
  const turned = new THREE.Quaternion();
  // (the QA scripts' clock, ./pacing.js's measure: `manual` stops the loop's frames, `step` runs one
  // by hand, without its draw when `dry`; `timing` the last frames' step and draw, in ms)
  let manual = false;
  let stepping = false;
  let dry = false;
  const SPAN = 120;
  const took = { step: new Float32Array(SPAN), draw: new Float32Array(SPAN), n: 0 };
  let stepFrom = 0;
  const draw = (dt) => {
    const t1 = performance.now();
    took.step[took.n % SPAN] = t1 - stepFrom;
    if (dry) {
      took.draw[took.n++ % SPAN] = 0;
      return;
    }
    if (nudged) {
      turned.copy(camera.quaternion);
      camera.rotateY(nudged);
      camera.updateMatrixWorld();
    }
    if (thinned.length && frames % THIN === 0)
      for (const w of thinned) {
        const l = w.deref();
        if (l) l.shadow.needsUpdate = true;
      }
    renderer.info.reset(); // (counted across the composer's passes: `drawn`)
    composer.render(dt);
    if (nudged) camera.quaternion.copy(turned);
    took.draw[took.n++ % SPAN] = performance.now() - t1;
  };
  // what a slow device gives back before sharpness, one thing each time the
  // watchdog finds the frames slow (lib/three/renderer.js `watchdog`'s `shed`):
  // the glow drawn at half its size, then the moving shadows drawn one frame in
  // THIN, then no glow; true while something was given. (The shadows were turned
  // off, `castShadow`: that is in every lit material's program, so all of them
  // were built again in the very frames that were already slow, and the gate's and
  // the island's shadows, drawn once and kept, gave nothing back for it. Thinned,
  // no program changes and nothing pops: a shadow that moves follows at a sixth of
  // the frames, and one that stands still was never redrawn)
  const THIN = 6;
  const thinned = []; // (held weakly: a party let go on low is let go with its lights)
  const thinShadows = () => {
    let any = false;
    for (const s of new Set([gate.scene, uni.scene, pass.scene]))
      s.traverse((o) => {
        if (o.isLight && o.castShadow && o.shadow.autoUpdate) {
          o.shadow.autoUpdate = false;
          o.shadow.needsUpdate = true;
          thinned.push(new WeakRef(o));
          any = true;
        }
      });
    return any;
  };
  const shed = () => {
    if (bloom.enabled && bloom.side > BLOOM_MAX_SIDE / 2) {
      bloom.side = BLOOM_MAX_SIDE / 2;
      sizePost();
      return true;
    }
    if (thinShadows()) return true;
    if (bloom.enabled) {
      bloom.enabled = false;
      return true;
    }
    return false;
  };
  let frames = 0;
  let lastNow = 0; // (the last frame's `now`, for the party's walk)
  // the universe's shaders and textures go up to the chip while you're still at the gate
  let disposed = false;
  // (against the composer's buffer, as it will be drawn: the canvas's shaders are tone mapped, and others)
  uni.ready.then(() => !disposed && precompile(renderer, uni.scene, camera, uni.scene, composer.readBuffer)).catch(() => {});

  const api = {
    ready: gate.ready,
    // everything the gate draws sent to the chip behind the loading screen, its first frame drawn
    // once out of sight, so the screen lifts on a frame that doesn't stop (lib/three/gpuWork)
    async prepare(onProgress, { alive = () => true, frame } = {}) {
      const on = () => alive() && !disposed;
      place();
      await precompilePasses(renderer, composer, camera);
      if (!on()) return;
      await prepareScene({ renderer, roots: [gate.scene], scene: gate.scene, camera, target: composer.readBuffer, render: () => composer.render(0), onProgress, alive: on, ...(frame ? { frame } : {}) });
    },
    enter,
    leave,
    focus,
    hero: (skip) => hero(Boolean(skip)),
    party: {
      go: (spot) => stage.go(spot),
      fire: (what) => stage.fire(what),
      skip: () => stage.skip(),
      hold: (on) => stage.hold(on),
      through: () => stage.through(),
      walk: (go, at) => stage.walk(go !== false, at),
      stick: (x, y) => stage.walker?.stick(x, y),
      jump: (down) => stage.walker?.jump(down),
      look: (dx, dy) => stage.drag(dx, dy),
      first: () => stage.walker?.first() ?? false,
      // (sat at a table or at a station in the Tiffin House, still there for the others: where you stood, still)
      where: () => (stage.walking ? stage.walker.state() : stage.tiffin?.holds && stage.walker ? { ...stage.walker.state(), moving: false, speed: 0 } : null),
      // (online: who you walk as, and everyone else on foot at the party, ./useWalkOnline.js)
      who: () => (stage.walking || stage.tiffin?.holds ? (stage.walker?.who?.() ?? null) : null),
      swap: () => (stage.walking ? stage.walker.swap?.() : null),
      rewear: () => (stage.walking ? stage.walker.rewear?.() : null),
      others: (list) => stage.walker?.others?.(list),
      music: (at) => stage.music(at),
      beat: () => stage.beat,
      calm: (on) => stage.calm(on),
      // the Tiffin House (./tiffin/run.js): what the HUD shows, what it does, Esc
      tiffin: {
        peek: () => stage.tiffin?.peek() ?? null,
        act: (id, value, how) => stage.tiffin?.act(id, value, how) ?? false,
        back: () => stage.tiffin?.back() ?? false,
        thumb: (id) => stage.tiffin?.thumb(id) ?? '',
        // (the part of the screen its HUD leaves free, a station's view fitted into it: ./tiffin/framing.js)
        frame: (area) => stage.tiffin?.frame?.(area),
        // (what the step wants the hand on, the first time at a station: ./tiffin/pointer.js)
        point: (want) => stage.tiffin?.point?.(want),
        // The controller cursor uses the same ray picking as the pointer.
        pointer: (kind, x, y) => {
          if (!stage.on || !stage.tiffin?.holds) return false;
          const box = el.getBoundingClientRect();
          if (!box.width || !box.height) return false;
          const unit = (n) => Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0.5;
          const event = { clientX: box.left + unit(x) * box.width, clientY: box.top + unit(y) * box.height };
          if (kind === 'hover') return Boolean(stage.pick(event, el));
          if (kind === 'grab') return Boolean(stage.grab(event, el));
          if (kind === 'move') stage.carry(event, el);
          else if (kind === 'drop') stage.carry(event, el, true);
          else if (kind === 'cancel') stage.carry(event, el, 'cancel');
          else if (kind === 'click') stage.click(event, el);
          else return false;
          return true;
        },
      },
    },
    partyScreen(fn) {
      partyScreen = fn;
      if (!fn) seenWall = false;
    },
    readList: () => focus('doc'),
    friends: () => focus('friends'),
    stop: (name) => focus(name),
    walk: (where) => setWalk(where),
    get walking() {
      return walk.on;
    },
    // which floor you're walking ('talkies' or 'island'), or null
    get walkingAt() {
      return walk.on ? walk.place : null;
    },
    // on foot: stood at { x, z, yaw, y } on the floor you're on (for the QA scripts)
    put: (at) => walk.on && walk.go(floors[walk.place], at),
    stick: (x, y) => walk.stick(x, y),
    look: (dx, dy) => walk.on && walk.look(dx, dy),
    jump: (down) => walk.on && walk.jump(down),
    walker: () => walk.state(),
    others: (list, place) => walk.others(list, place),
    talking: (names) => walk.talking(names),
    // on foot: V's turn (your own eyes, or over the shoulder), the other of
    // your ship's two, and who you are ({ party, index, id, look }, once loaded)
    first: () => walk.first(),
    swap: () => walk.swap(),
    rewear: () => walk.rewear(),
    who: () => walk.who(),
    // the seats: sit in the one on offer, get up, or move a seat along or a row over
    sit: () => walk.sit(),
    stand: () => walk.stand(),
    shift: (dc, dr) => walk.shift(dc, dr),
    get sat() {
      return Boolean(walk.sat);
    },
    // a video on the hall's screen: `fn` gets the screen's four corners on
    // the page each frame (top left, top right, bottom right, bottom left,
    // in CSS px from the canvas's corner), or null while it's out of sight
    onScreen(fn) {
      onScreen = fn;
      uni.showing(Boolean(fn));
      if (!fn) seen = false;
    },
    // the camera turned this far (radians) about its own upright for the frames
    // drawn while it's set, and put back after each (for scripts/dickansh-frames.mjs:
    // the same frame from a hair to one side, to see what crawls)
    nudge(rad = 0) {
      nudged = rad;
    },
    // the scene's clock by hand (scripts/dickansh-smooth.mjs: the same input at 30, 60 and 144
    // frames a second, and the script's share of a frame): manual(true) stops the loop's frames,
    // step(ms, now, { draw }) runs one (`draw: false` leaves the draw out), manual(false) gives
    // the clock back
    manual(on) {
      manual = Boolean(on);
      if (!manual) ctx.invalidate?.();
    },
    step(ms, now, { draw: drawIt = true } = {}) {
      stepping = true;
      dry = !drawIt;
      try {
        return api.render(ms, now);
      } finally {
        stepping = false;
        dry = false;
      }
    },
    // the last frames' JS time, ms each: the step (everything but the draw) and the draw
    get timing() {
      const n = Math.min(took.n, SPAN);
      const at = (a) => Array.from({ length: n }, (_, i) => a[(took.n - n + i) % SPAN]);
      return { step: at(took.step), draw: at(took.draw), frames: took.n };
    },
    get camera() {
      return camera;
    },
    // the sharpness held where it started, the watchdog off (for the QA scripts:
    // software GL is slow enough to trip it, at a different moment each run)
    hold() {
      held = true;
      gl.setRatio(ratio0);
    },
    // the orbit held at this yaw (radians), its idle turn stopped (the same frame before and after a change)
    aim(yaw) {
      goal.yaw = cam.yaw = yaw;
      idle = 0;
      stage.aim(yaw); // (and the party's orbit, ./herostage.js)
    },
    // the camera straight to where it's easing to (for the QA scripts' screenshots)
    snap() {
      Object.assign(cam, { yaw: goal.yaw, pitch: goal.pitch, dist: goal.dist });
      cam.target.copy(goal.target);
      settle();
      camera.fov = walk.on ? walk.fov : FOV;
      camera.updateProjectionMatrix();
    },
    get mode() {
      return mode;
    },
    get focused() {
      return focused;
    },
    // frames drawn so far (for the QA scripts: wait on frames, not the clock)
    get frames() {
      return frames;
    },
    // what the last frame cost: { calls, triangles } (the QA scripts' too)
    get drawn() {
      return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
    },
    // what the chip holds and what the last frame drew it with (scripts/dickansh-cost.mjs):
    // { calls, triangles, points, lines, textures, geometries, programs, eye }, and the scene it drew
    get cost() {
      const { render, memory, programs } = renderer.info;
      const { x, y, z } = camera.position;
      return { calls: render.calls, triangles: render.triangles, points: render.points, lines: render.lines, textures: memory.textures, geometries: memory.geometries, programs: programs?.length ?? 0, eye: [x, y, z].map((v) => Math.round(v * 10) / 10) };
    },
    get scene() {
      return pass.scene;
    },
    resize(w, h) {
      gl.setSize(w, h);
      ratio = gl.ratio;
      sizePost();
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    },
    update(props) {
      if (props?.onEvent) onEvent = props.onEvent;
      if (props?.photos) uni.setPhotos(props.photos);
    },
    lowerQuality() {
      if (lowered) return;
      lowered = true;
      bloom.enabled = false;
      for (const s of [gate.scene, uni.scene]) s.traverse((o) => o.isLight && (o.castShadow = false));
    },
    render(ms, now) {
      if (manual && !stepping) return false;
      stepFrom = performance.now();
      const dt = Math.min(0.05, ms / 1000);
      const wall = Math.min(0.25, ms / 1000); // the crossing keeps to the clock, however slow the frames
      const t = now / 1000;
      // the walks and the camera's follows keep to the clock: useScene hands a frame 50 ms at
      // most, so a slow device's frame is read off `now` instead, whole to a second (./pacing.js)
      const pace = frameTime(now, lastNow, dt);
      lastNow = now;
      if (gl.ratio !== ratio) {
        ratio = gl.ratio;
        sizePost();
      }
      idle += pace;
      const party = stage.frame(dt, wall, pace);
      if (party.island) arriveInUniverse();
      // (the page's player is under the canvas: where it's laid, the wall is a hole it shows
      // through, so whoever stands in front of the wall is in front of the video)
      const q = partyScreen && party.own ? stage.quad(el.clientWidth, el.clientHeight) : null;
      stage.hole(Boolean(q));
      if (partyScreen && (q || seenWall)) partyScreen(q);
      seenWall = Boolean(q);
      if (party.own) {
        pass.scene = party.scene;
        bloom.strength = party.bloom;
        planes(stage.tiffin?.holds ? PLANES.station : stage.walking ? PLANES.partyFoot : PLANES.party);
        sweep();
        draw(dt);
        frames += 1;
        if (!held && !dry) gl.watch(now);
        return true;
      }
      if (pass.scene === gate.scene) gate.update(dt, t, camera);
      else {
        uni.update(dt, t, (typeof focused === 'number' && focused >= 0) || near >= 0);
        stage.islandFrame(dt, t);
      }

      // the limits, then the ease toward the goal
      goal.pitch = Math.max(view.pitchMin, Math.min(view.pitchMax, goal.pitch));
      goal.dist = Math.max(view.distMin, Math.min(view.distMax, goal.dist));
      if (Number.isFinite(view.yawMax)) goal.yaw = Math.max(-view.yawMax, Math.min(view.yawMax, goal.yaw));
      if (mode === 'universe' && focused === -1 && idle > 4 && !ctx.reduced) goal.yaw += pace * 0.06;
      ease(share(focused !== -1 ? 2.6 : 3.2, pace));

      if (mode === 'warp' && warp) {
        warp.t += wall;
        // (up to the swirl, never through it: the veil hides the swap)
        const c = crossingAt(warp.t, Boolean(ctx.reduced));
        camera.position.lerpVectors(warp.from, toward.copy(gate.portalCenter).setZ(0.9), c.push);
        camera.lookAt(toward.copy(warp.look).lerp(gate.portalCenter, Math.min(1, c.push * 1.5)));
        camera.fov = c.fov;
        camera.updateProjectionMatrix();
        gate.setPower(c.power);
        bloom.strength = BLOOM + c.power * c.power * 1.2 + c.veil;
        over.set({ ...c, time: t, aspect: camera.aspect });
        if (c.swap) {
          // (and the island's first frame drawn from where the arrival is by now, not the portal's)
          arriveInUniverse(warp.t - SWAP);
          place();
          arriving(0, t);
        }
      } else if (walk.on) {
        // (on the clock's own pace, the stride in slices: ./hallwalk.js)
        walk.update(pace, t);
        const over = crossing(walk.place, walk.feet(), island.plan);
        if (over) cross(over);
        else if (walk.place === 'island') {
          const at = walk.feet();
          setNear(at.y > -0.5 ? exhibitNear(count, at.x, at.z) : -1);
        }
        bloom.strength = BLOOM;
      } else {
        place();
        if (arrive > 0) arriving(wall, t);
        else bloom.strength = party.bloom ?? BLOOM;
        stage.shake(camera);
      }
      if (pass.scene === uni.scene) uni.cull(camera.position);
      if (onScreen) {
        const q = mode === 'universe' && focused === 'talkies' && (walk.on || arrive <= 0) ? screenQuad() : null;
        if (q || seen) onScreen(q);
        seen = Boolean(q);
      }
      planes(pass.scene === gate.scene ? PLANES.gate : walk.on ? PLANES.foot : PLANES.orbit);
      sweep();
      draw(dt);
      frames += 1;
      if (!held && !dry) gl.watch(now);
      return true;
    },
    dispose() {
      disposed = true;
      counted();
      el.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onSkipKey);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
      el.removeEventListener('wheel', onWheel);
      document.removeEventListener('mousemove', onTakenMove);
      document.removeEventListener('pointerlockchange', onTaken);
      if (taken()) letGo(document);
      el.style.cursor = '';
      walk.dispose();
      stage.dispose();
      gate.dispose();
      uni.dispose();
      over.dispose();
      still.dispose();
      env.dispose();
      pmrem.dispose();
      composer.dispose?.();
      bloom.dispose?.();
      output.dispose();
      fxaa.dispose();
      gl.dispose();
    },
  };
  if (import.meta.env.DEV && typeof window !== 'undefined') window.__dickansh = api;
  // a scene made again (the graphics chip lost and back) starts at the gate: the page hears so
  queueMicrotask(() => {
    if (disposed) return;
    tell({ type: 'mode', mode });
    tell({ type: 'focus', index: -1 });
  });
  return api;
}
