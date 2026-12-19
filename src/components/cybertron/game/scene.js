// Cybertron's world, drawn: whichever area you're in (its stage), Optimus
// as a robot or a truck and the change between them piece by piece
// (chunks.js), the Autobots standing about (looking round at him as he
// comes, turning on their feet when he's well round, greeting him each in
// their own way and talking with their hands while their lines play), the
// Decepticons closing in (walking where their brains move them, strafing
// with their legs to it and their guns on him, kicking with each shot,
// flinching, a boss's taunt and the brace before its heavy shot, going over
// the way they were shot), the bolts, flashes and fireballs, energon lying
// about, the mission's beacon, and the chase camera. sim.js says where
// everything is; this only shows it (bodies.js says how it looks).
//
// createGame(gfx, { tier }) → Promise<{ setArea(id), render(sim, view, dt),
//   events(list, sim), resize(w, h), precompile(), lowerQuality(level), info(), cost(), dispose() }>
// It draws on the world runtime's renderer (`gfx`, rt.gfx: ./module.js),
// which sizes it, sets its sharpness and is lost and made again as a whole;
// what it sets on that renderer for its own frames (no tone mapped by the
// renderer, renderer.info counted over the whole frame) is set only while
// it draws them and put back after, and what it sets for its life (the
// shadow map) goes back as it goes. When frames run late the
// runtime's governor tells it a level (`lowerQuality`), and it draws a step
// softer through its post, as its own pace did.
// An area is shown only once it's ready on the graphics chip (`prepare`:
// its pictures sent, every shader made for where it's drawn, one frame
// drawn whole out of sight), and what the area before it held there is let
// go as it's left (./held.js); scripts/cybertron-cost.mjs counts both.
// `view` is the camera: { yaw, pitch, zoom } (GameWorld.jsx turns it), and
// `travellers`, the others online here (./ghosts.js).

import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { budget, device, holdsSharp } from '../../../lib/device';
import { createLoose } from './loose';
import { sharpnessAt } from './qualityStep';
import { createPost } from '../../universe/post';
import { makeFigure, makeThing } from './bots';
import { bake, centresOf, cluster, makeTransformer } from './chunks';
import { createEffects } from './effects';
import { ENEMY_KINDS, FORMS, ROBOT, TRANSFORM } from './rules';
import { createFoeBody, createPersonBody, hashSeed, localMotion } from './bodies';
import { groundWorld } from '../../../lib/three/groundwork';
import { houseOn } from '../../../lib/three/house';
import { createFeel, feelGroups } from '../../../lib/three/feel';
import { wireImpacts } from '../../../lib/three/impacts';
import { createDust } from '../../../lib/three/dust';
import { createImpacts, impactGroups } from '../../../lib/impact';
import { createVehicleFeel, feelGroups as rideFeelGroups } from '../../../lib/vehicleFeel';
import { createSpring, springGroups } from '../../../lib/spring';
import { createGhosts } from '../../middleearth/shared/ghosts';
import { ghostFigure, ghostPose } from './ghosts';
import { CAM, createCamera } from './camera';
import { costOf, heldBy, letGo } from './held';
import { keptChange, readyArea } from './ready';
import { createLightPool } from '../../../lib/three/light/lightPool';

const STAGES = {
  iacon: () => import('./stage/iacon'),
  base: () => import('./stage/base'),
  jasper: () => import('./stage/jasper'),
  kaon: () => import('./stage/kaon'),
};
const plainStage = () => import('./stage/plain');

export async function createGame(gfx, { tier = 'high' } = {}) {
  const detected = device();
  const shadowBudget = budget(tier === 'high' && tier === detected.tier ? detected.detail : tier);
  // (the runtime's: sRGB out, its frame guard on, its sharpness the
  // runtime's at the budget's ratio, ./module.js)
  const { renderer } = gfx;
  const lent = { shadows: renderer.shadowMap.enabled, shadowType: renderer.shadowMap.type };
  renderer.shadowMap.enabled = Boolean(shadowBudget.shadows);
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // (a frame of its own: no tone mapped by the renderer, as on the renderer
  // it made, since the post does it; renderer.info counted over the whole
  // frame, its passes and all, for info(); both put back after)
  const during = (draw) => {
    const autoReset = renderer.info.autoReset;
    const toneMapping = renderer.toneMapping;
    renderer.info.autoReset = false;
    renderer.toneMapping = THREE.NoToneMapping;
    try {
      return draw();
    } finally {
      renderer.info.autoReset = autoReset;
      renderer.toneMapping = toneMapping;
    }
  };

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(CAM.robot.fov, 1, 0.6, 9000);
  const post = createPost(renderer, scene, camera, { small: tier !== 'high' && tier !== 'ultra' });
  const pmrem = new THREE.PMREMGenerator(renderer);
  // (each kept as the buffer it was drawn into: letting go of its picture
  // alone leaves the buffer on the chip, one more at every bridge crossed)
  const room = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = room.texture;
  scene.environmentIntensity = 0.45;
  let skyEnv = null; // (an area's sky, as light: setArea)
  const effects = createEffects(scene, { tier });
  // the house look (lib/three/house), as on the universe map: the shade one
  // colour from the area's light (its key and its sky or ambient light, read
  // through these two, copied from whichever area's on); the post pass
  // already tone-maps the house's way, and each area keeps its own fog
  const lookSun = { color: new THREE.Color(), intensity: 0 };
  const lookSky = { color: new THREE.Color(), intensity: 0 };
  const areaLights = { key: null, sky: null };
  const lightsOf = () => {
    const { key, sky } = areaLights;
    lookSun.color.copy(key?.color ?? lookSun.color);
    lookSun.intensity = key?.intensity ?? 0;
    lookSky.color.copy(sky?.color ?? lookSky.color);
    lookSky.intensity = sky?.intensity ?? 0;
  };
  const house = houseOn({ renderer, scene, sun: lookSun, hemi: lookSky, toneMap: false, look: { fog: false } });
  let houseFrames = 0;

  // what's in the scene for the area you're in
  let stage = null;
  let areaId = null;
  let people = new Map(); // id → figure (and its mind: bodies.js's createPersonBody)
  const foes = new Map(); // id → { figure, boomed }
  const matrixModel = { object: null, loading: null }; // (the Matrix, once a mission puts it down)
  // the Matrix's light, in the scene from the start and dark (at nought)
  // till the Matrix is there, in every area: a light shown, hidden, added
  // or taken away in the middle of play changes the count of lights, and
  // that is another shader for everything lit, all made again in that frame
  const matrixLight = new THREE.PointLight('#9fe4ff', 0, 60, 2);
  scene.add(matrixLight);
  // and for the same reason the area's own (its fires, its strips, the
  // vats' glow: a stage's `lamps`, kept out of the scene as numbers): six,
  // the most an area has, made once and handed them each frame, the rest
  // at nought. Made with each stage, the count changed area to area.
  const lamps = createLightPool(scene, 6).lights;
  const lampsOf = (want = []) =>
    lamps.forEach((l, i) => {
      const w = want[i];
      l.intensity = w ? w.intensity : 0;
      if (!w) return;
      l.position.copy(w.position);
      l.color.copy(w.color);
      l.distance = w.distance;
    });
  // the shake (lib/three/feel: still under reduced motion, and the hitstop
  // GameWorld steps by). The old jolts were metres: a boss going up, 2.4, was
  // ±1.2 m; `jolt(k)` gives each its old size at its peak, and the feel's
  // square makes the small ones smaller on the way down
  const JOLT = 2.4;
  const feel = createFeel({ offset: JOLT / 2, baseFov: CAM.robot.fov });
  feel.set({ decay: 2.5 });
  const jolt = (k) => feel.trauma(Math.sqrt(Math.min(1, k / JOLT)));
  // the truck's weight (lib/vehicleFeel), eased rather than set: its old
  // lean (a slide's 0.01 a m/s, the wheel's 0.05 at speed, to ±0.08) and
  // squat (the throttle's 0.02, to ±0.04), and a squash for a bump or a
  // landing; the robot's landing squash a spring kicked by how hard he
  // came down. Both scale a form about its feet from its own size.
  const rideFeel = createVehicleFeel({ rollPer: 0.01, rollMax: 0.08, pitchPer: 0.02, pitchMax: 0.04, squashPerLanding: 0.006, squashPerHit: 0.1 });
  const landing = createSpring({ k: 120, c: 8, max: 0.3 });
  const sized = new WeakMap(); // a form → its own scale
  const squashed = (o, s) => {
    if (!sized.has(o)) sized.set(o, o.scale.clone());
    const k = sized.get(o);
    o.scale.set(k.x * (1 + s / 2), k.y * (1 - s), k.z * (1 + s / 2));
  };
  const jolts = { landed: 0, hit: 0 };
  let loose = null; // the area's loose crates (./loose.js)
  // a bump or a landing: a thud by how hard, from where, and a puff there
  const knockDust = createDust({ count: 64, colour: 0x9aa3ad, size: 1.4 });
  scene.add(knockDust.mesh);
  const knockRules = createImpacts();
  const ear = new THREE.Vector3();
  const knocks = wireImpacts({
    rules: knockRules,
    dust: knockDust,
    shake: (k) => jolt(k * 4),
    listener: () => ({ position: camera.position.toArray(), forward: camera.getWorldDirection(ear).toArray() }),
  });
  // the hero's light: a soft key from over the camera's shoulder, so the
  // one you play reads against a city at night, as a third-person game lights him
  const heroLight = tier === 'low' ? null : new THREE.PointLight('#e6eeff', 0, 46, 2);
  if (heroLight) scene.add(heroLight);
  const muzzleAt = new THREE.Vector3();
  const foeMuzzle = new THREE.Vector3();
  // what's happened since the last frame, for the bodies: hits on Optimus
  // (where the shot was), his own shots, a mission done
  const happened = { hitMe: null, fired: false, won: false };
  let lastFlinch = -1;
  let playerFall = null;
  const player = { root: new THREE.Group(), robot: null, vehicle: null, forms: { robot: null, vehicle: null }, change: null, kinds: null, warm: null };
  scene.add(player.root);
  // the others online in the area you're in (GameWorld's useTravellers, as
  // `view.travellers`): each this area's hero, pale (./ghosts.js); the card
  // over his head and the ring at his feet sized for a robot of nine metres
  let heroes = { robot: 'optimus-wfc', vehicle: 'cybertruck' };
  const others = createGhosts({ make: () => ghostFigure(heroes), animate: ghostPose, tag: 1.5, halo: 6, snap: 40 });
  scene.add(others.group);
  // the mission's beacon: a column of light where you're meant to go
  const beaconMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc44a').multiplyScalar(1.6), transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  const beaconGeo = new THREE.CylinderGeometry(4, 4, 300, 24, 1, true);
  beaconGeo.translate(0, 150, 0);
  const beacon = new THREE.Mesh(beaconGeo, beaconMat);
  beacon.visible = false;
  scene.add(beacon);
  // a drive step's gates, as rings standing on the road
  const gateMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb03a').multiplyScalar(2), toneMapped: false });
  const gateGeo = new THREE.TorusGeometry(1, 0.06, 8, 48);
  const gates = new THREE.InstancedMesh(gateGeo, gateMat, 16);
  gates.count = 0;
  gates.frustumCulled = false;
  scene.add(gates);

  let loading = Promise.resolve();
  let generation = 0;
  let setting = 0; // (the area being set, till it's ready: nothing is drawn meanwhile)

  // each area's floor light, baked when it's built (after Bruno Simon's
  // folio: lib/three/groundwork): the city's soft shadows and the sky's
  // occlusion on its ground, a bounce off it, a soft blob under every robot,
  // with a nearby live shadow pass in Iacon and Kaon
  let ground = null;
  const clearArea = () => {
    ground?.dispose();
    ground = null;
    const left = heldBy(null);
    if (stage) {
      scene.remove(stage.group);
      heldBy(stage.group, left);
      stage.dispose();
      stage = null;
    }
    lampsOf();
    for (const f of people.values()) {
      scene.remove(f.group);
      heldBy(f.group, left);
      f.dispose();
    }
    people = new Map();
    // (one still loading is let go when it comes: foeFor's own check)
    for (const { figure } of foes.values()) {
      if (!figure) continue;
      scene.remove(figure.group);
      heldBy(figure.group, left);
      figure.dispose();
    }
    foes.clear();
    // (what the area left held on the chip, but for what's still in the scene)
    letGo(left, heldBy(scene));
  };

  // Optimus's two forms for an area (Fall of Cybertron's on Cybertron,
  // Prime's on Earth), and each cut into chunks once for the changes
  const loadPlayer = async (robotKind, vehicleKind) => {
    if (player.kinds === `${robotKind}/${vehicleKind}`) return;
    player.kinds = `${robotKind}/${vehicleKind}`;
    const was = heldBy(null);
    for (const o of [player.robot?.group, player.vehicle, player.warm?.group]) {
      if (!o) continue;
      player.root.remove(o);
      heldBy(o, was);
    }
    player.robot?.dispose();
    player.warm?.dispose();
    player.warm = null;
    letGo(was, heldBy(scene));
    const [robot, vehicle] = await Promise.all([makeFigure(robotKind, { shadows: renderer.shadowMap.enabled }), vehicleKind ? makeThing(vehicleKind, { shadows: renderer.shadowMap.enabled }) : null]);
    player.robot = robot;
    player.vehicle = vehicle;
    for (const o of [robot.group, vehicle]) o?.traverse((m) => m.isMesh && m.material && 'envMapIntensity' in m.material && (m.material.envMapIntensity = 1.3));
    player.forms = { robot: null, vehicle: null };
    player.root.add(robot.group);
    robot.update(0.016);
    // (a robot whose own model changes, Megatron, needs no chunks: his clip)
    if (!vehicle || robot.spec?.clips?.toVehicle) return;
    player.root.add(vehicle);
    vehicle.visible = false;
    // the chunks: the truck's once and for all, the robot's from how he stands
    const n = tier === 'low' ? 30 : 48;
    const vParts = bake(vehicle, vehicle);
    player.forms.vehicle = { parts: vParts, ...cluster(vParts, n, 2), kind: 'vehicle' };
    const rParts = bake(robot.group, robot.group);
    player.forms.robot = { parts: rParts, ...cluster(rParts, n, 1), kind: 'robot' };
    player.warm = keptChange(player.forms);
    player.root.add(player.warm.group);
  };

  // (an area ready on the chip before it's shown: ./ready.js)
  let disposed = false;
  const prepare = (alive) => {
    house.adopt(scene);
    return readyArea({ renderer, scene, camera, target: post.target, draw: () => during(() => post.render(size.w, size.h)), alive: () => alive() && !gfx.lost && !disposed });
  };

  const setArea = (area) => {
    const my = ++generation;
    setting = my;
    const done = () => setting === my && (setting = 0);
    loading = (async () => {
      clearArea();
      // Groundwork may have disabled the renderer’s shadow pass in the old area.
      renderer.shadowMap.enabled = Boolean(shadowBudget.shadows);
      areaId = area.id;
      heroes = area.player;
      const look = area.look ?? {};
      const fog = look.fog ?? ['#0b1220', 150, 2600];
      scene.fog = new THREE.Fog(fog[0], fog[1], Math.max(fog[2], 1800));
      // (the metal shines with the room it's in: dim at night in Iacon)
      scene.environmentIntensity = look.env ?? 0.45;
      scene.background = new THREE.Color(fog[0]);
      effects.energon(look.energon);
      loose?.dispose();
      loose = null;
      // (the crates come with the area, so the warm-up below readies them
      // too; one that's slow, its physics still downloading, isn't waited for)
      const crates = createLoose({ area, parent: scene, dev: device(), impacts: knocks })
        .then((l) => (my === generation ? (loose = l) : l.dispose()))
        .catch(() => {});
      const make = (STAGES[area.id] ?? plainStage)();
      const [mod] = await Promise.all([make, loadPlayer(area.player.robot, area.player.vehicle)]);
      if (my !== generation) return;
      stage = await mod.buildStage(area, { renderer, tier, shadowBudget });
      if (my !== generation) {
        stage.dispose();
        stage = null;
        return;
      }
      scene.add(stage.group);
      const sunPass = Boolean(stage.followShadow);
      if (sunPass) {
        // A bake in the previous area may have cleared the reused player’s casting flags.
        for (const form of [player.robot?.group, player.vehicle]) form?.traverse((mesh) => {
          if (mesh.isMesh) mesh.castShadow = true;
        });
      }
      lampsOf(stage.lamps);
      areaLights.key = null;
      areaLights.sky = null;
      stage.group.traverse((o) => {
        areaLights.key ??= o.isDirectionalLight ? o : null;
        areaLights.sky ??= o.isHemisphereLight || o.isAmbientLight ? o : null;
      });
      lightsOf();
      // (an area under a roof keeps its own light: the roof would shade all of it)
      if (stage.floor?.length && area.ceiling == null) {
        let key = null;
        stage.group.traverse((o) => (key ??= o.isDirectionalLight ? o : null));
        const B = area.bounds ?? { maxX: 200, maxZ: 200 };
        const R = Math.max(B.maxX, B.maxZ) + 40;
        ground = groundWorld({
          renderer,
          scene,
          floor: stage.floor,
          area: { x0: -R, z0: -R, w: R * 2, d: R * 2 },
          sun: key,
          casters: [stage.group],
          movers: [{ object: player.root, size: [3.2, 3.2] }, ...[...people.values()].map((f) => ({ object: f.group, size: [3.2, 3.2] }))],
          shade: 0x16141c,
          tier,
          auto: true,
          sunPass,
          blobOpacity: sunPass ? 0.45 : 0.75,
        });
      }
      // the metal shines with the place's own sky (Iacon's fires low on
      // the horizon, the desert's sun), or the room it's in, under a roof
      let sky = null;
      stage.group.traverse((o) => (sky ??= o.userData.sky ? o : null));
      skyEnv?.dispose();
      skyEnv = null;
      if (sky) {
        const env = new THREE.Scene();
        const shell = new THREE.Mesh(sky.geometry, sky.material);
        shell.scale.setScalar(0.02); // (the cube camera sees 100 m; the sky's drawn by direction)
        env.add(shell);
        skyEnv = pmrem.fromScene(env, 0.03);
      }
      scene.environment = (skyEnv ?? room).texture;
      // the people of the place, standing where they stand
      const made = await Promise.all(
        area.people.map((p) =>
          makeFigure(p.kind, { shadows: renderer.shadowMap.enabled, seed: hashSeed(p.id) }).then((f) => {
            f.group.position.set(p.x, p.y ?? 0, p.z);
            f.group.rotation.y = p.yaw ?? 0;
            f.home = p.yaw ?? 0;
            f.mind = createPersonBody({ kind: p.kind, home: p.yaw ?? 0, seed: hashSeed(p.id) });
            return [p.id, f];
          }),
        ),
      );
      if (my !== generation) return;
      for (const [id, f] of made) {
        people.set(id, f);
        scene.add(f.group);
        ground?.track(f.group, [3.2, 3.2]);
      }
      await Promise.race([crates, new Promise((done) => setTimeout(done, 3000))]);
      if (my !== generation) return;
      await prepare(() => my === generation);
    })().finally(done);
    return loading;
  };

  // a Decepticon's figure, made the first time it's seen
  const foeFor = (e) => {
    if (foes.has(e.id)) return foes.get(e.id);
    const entry = { figure: null, boomed: false, pending: true, mind: createFoeBody({ kind: e.model ?? e.kind, boss: e.boss, seed: hashSeed(e.id), cooldown: ENEMY_KINDS[e.kind]?.cooldown ?? 1 }), hit: null, fired: false };
    foes.set(e.id, entry);
    makeFigure(e.model ?? e.kind, { shadows: false, seed: hashSeed(e.id) }).then((f) => {
      if (foes.get(e.id) !== entry) return f.dispose();
      entry.figure = f;
      entry.pending = false;
      scene.add(f.group);
      ground?.track(f.group, [3.2, 3.2]);
    });
    return entry;
  };

  // the change from one form to the other, as it happens
  const startChange = (to) => {
    const { robot, vehicle, forms } = player;
    if (robot?.spec?.clips?.toVehicle && robot.hold) {
      player.change = { clip: true, to };
      return;
    }
    if (!robot || !forms.robot || !forms.vehicle) return;
    // the robot as he stands right now, cut where he was cut before
    const rParts = bake(robot.group, robot.group);
    const rForm = { parts: rParts, ids: forms.robot.ids, centres: centresOf(rParts, forms.robot.ids, forms.robot.centres.length / 3), kind: 'robot' };
    const from = to === 'vehicle' ? rForm : forms.vehicle;
    const into = to === 'vehicle' ? { ...forms.vehicle, kind: 'vehicle' } : { ...rForm, kind: 'robot' };
    const t = makeTransformer(from, into);
    player.change?.t.dispose();
    player.change = { t, to };
    player.root.add(t.group);
    robot.group.visible = false;
    vehicle.visible = false;
  };
  const endChange = (mode) => {
    if (player.change && !player.change.clip) {
      player.root.remove(player.change.t.group);
      player.change.t.dispose();
    }
    player.change = null;
    if (player.robot?.spec?.clips?.toVehicle) {
      // (his own model, either way: held at its vehicle, or let go to stand)
      player.robot.group.visible = true;
      if (mode === 'robot') player.robot.release?.();
      return;
    }
    if (player.robot) player.robot.group.visible = mode === 'robot';
    if (player.vehicle) player.vehicle.visible = mode === 'vehicle';
  };

  // ── the camera ── (./camera.js)
  const { place: placeCamera } = createCamera({ camera, feel, knocks, heroLight, root: player.root });

  // ── a frame ──
  const size = { w: 1, h: 1 };
  let clock = 0;
  const spark = [];
  const gm = new THREE.Matrix4();
  const gq = new THREE.Quaternion();
  const gs = new THREE.Vector3();
  const gp = new THREE.Vector3();

  const drawn = { calls: 0, triangles: 0 }; // (the last frame's, whole)
  const render = (sim, view, dt) => {
    if (gfx.lost) return;
    clock += dt;
    const p = sim.player;
    loose?.step(dt, p);
    // Optimus
    player.root.position.set(p.x, p.y, p.z);
    player.root.rotation.y = p.yaw;
    if (p.shifting > 0 && !player.change && player.robot) startChange(p.shiftTo);
    const clips = player.robot?.spec?.clips?.toVehicle ? player.robot.spec.clips : null;
    if (player.change?.clip) {
      // Megatron changing on his own clip, a little quicker than it plays
      const k = 1 - p.shifting / TRANSFORM.time;
      const [a, b] = player.change.to === 'vehicle' ? clips.toVehicle : clips.toRobot;
      player.robot.hold(clips.transform, a + (b - a) * Math.min(1, k));
      if (Math.random() < dt * 20) effects.spark(p.x + (Math.random() - 0.5) * 7, p.y + Math.random() * 9, p.z + (Math.random() - 0.5) * 7);
      if (!p.shifting) endChange(p.mode);
    } else if (clips) {
      player.robot.group.visible = true;
      // (a tank while he's one; on his feet otherwise, whatever left him
      // held: getting up after going down in it, or a bridge crossed)
      if (p.mode === 'vehicle') player.robot.hold(clips.transform, clips.vehicle);
      else player.robot.release();
    } else if (player.change) {
      const k = 1 - p.shifting / TRANSFORM.time;
      player.change.t.set(k);
      if (Math.random() < 0.5) {
        const n = player.change.t.sparks(k, spark, 3);
        for (let i = 0; i < n; i++) {
          gp.copy(spark[i]).applyMatrix4(player.root.matrixWorld);
          effects.spark(gp.x, gp.y, gp.z);
        }
      }
      if (!p.shifting) endChange(p.mode);
    } else if (player.robot) {
      player.robot.group.visible = p.mode === 'robot';
      if (player.vehicle) player.vehicle.visible = p.mode === 'vehicle';
    }
    if (player.robot && p.mode === 'robot' && !player.change) {
      // his feet on the ground he covers: along his facing, and across it
      // as he strafes with his gun on something
      const { speed, side } = localMotion(p.vx, p.vz, p.yaw);
      const state = p.dead ? 'dead' : !p.grounded ? (p.vy > 0 ? 'jump' : 'fall') : Math.hypot(speed, side) > 0.8 ? 'walk' : 'idle';
      const aiming = view.firing && !p.dead;
      // the gun arm along the aim, in his own frame
      const rel = view.yaw - p.yaw;
      // hit: thrown back from where it came (not every hit of a burst)
      if (happened.hitMe && !p.dead && clock - lastFlinch > 0.6) {
        lastFlinch = clock;
        const away = [p.x - happened.hitMe.x, p.z - happened.hitMe.z];
        const n = Math.hypot(away[0], away[1]) || 1;
        playerFall = [away[0] / n, away[1] / n];
        const c = Math.cos(p.yaw);
        const sn = Math.sin(p.yaw);
        player.robot.gesture?.('stagger', { dir: [playerFall[0] * c - playerFall[1] * sn, 0, playerFall[0] * sn + playerFall[1] * c] });
      }
      if (happened.fired && aiming) player.robot.recoil?.();
      player.robot.play(state, { speed, side, aim: aiming ? [Math.sin(rel), Math.sin(view.pitch) + 0.05, Math.cos(rel)] : null, fall: p.dead ? playerFall : null });
      player.robot.update(dt);
    }
    const ride = clips ? player.robot?.group : player.vehicle;
    if (ride && p.mode === 'vehicle' && !player.change) {
      // the truck (or the tank) leans into a slide and squats as it pulls away
      const lean = rideFeel.step({ lateralAccel: p.slide + p.steer * Math.min(1, Math.abs(p.speed) / 30) * 5, forwardAccel: view.throttle ?? 0, landed: jolts.landed, hit: jolts.hit }, dt);
      ride.rotation.z = lean.roll;
      ride.rotation.x = lean.pitch;
      squashed(ride, lean.squash);
    } else if (clips && player.robot) player.robot.group.rotation.set(0, 0, 0);
    jolts.landed = jolts.hit = 0;
    // his landing, on its spring (the truck has its own, above)
    const down = landing.step(dt);
    if (player.robot && p.mode === 'robot' && !player.change) squashed(player.robot.group, down);
    // the people of the place: looking round at him as he comes, turning
    // on their feet once he's well round, greeting him, talking with their
    // hands while their lines play, a fist up when a mission's done
    if (stage) {
      const you = p.dead ? null : { x: p.x, z: p.z };
      const eyes = { x: p.x, y: p.y + (p.mode === 'vehicle' ? 2.6 : ROBOT.height * 0.88), z: p.z };
      for (const [id, f] of people) {
        const who = sim.area.people.find((q) => q.id === id);
        if (!who) continue;
        const out = f.mind.step(dt, { me: who, you, say: sim.talk?.id === id ? { token: sim.talk, line: sim.talk.line } : null, win: happened.won && Math.hypot(p.x - who.x, p.z - who.z) < 90 });
        f.group.rotation.y = out.yaw;
        f.look?.(out.look ? eyes : null);
        f.gesture?.(out.gesture?.name ?? null, out.gesture ?? {});
        // (a few heavy steps as it turns on the spot)
        f.play(out.stepSpeed > 0.05 ? 'walk' : 'idle', { speed: out.stepSpeed * f.height * 0.2 });
        f.update(dt);
      }
    }
    // the Decepticons
    const seen = new Set();
    for (const e of sim.enemies) {
      seen.add(e.id);
      const entry = foeFor(e);
      const f = entry.figure;
      if (!f) continue;
      f.group.position.set(e.x, e.y, e.z);
      f.group.rotation.y = e.yaw;
      // Megatron or Barricade as his own model changes: its clip, robot to
      // vehicle and back
      const change = f.spec?.clips?.toVehicle && f.hold ? f.spec.clips : null;
      const F = FORMS[e.kind];
      const alt = F && e.form === F.alt;
      if (change && F && (e.shift > 0 || alt)) {
        const [a, b] = alt ? change.toVehicle : change.toRobot;
        const k = e.shift > 0 ? 1 - e.shift / (alt ? F.shift : F.back) : 1;
        f.hold(change.transform, e.shift > 0 ? a + (b - a) * k : change.vehicle);
        if (e.shift > 0 && Math.random() < dt * 14) effects.spark(e.x + (Math.random() - 0.5) * 8, e.y + Math.random() * e.h * 1.4, e.z + (Math.random() - 0.5) * 8);
        f.update(dt);
        if (e.dead && !entry.boomed) {
          entry.boomed = true;
          effects.boom(e.x, e.y + e.h * 0.4, e.z, e.boss ? 16 : 9);
        }
        f.group.visible = !e.dead || (e.gone ?? 0) < 3;
        entry.hit = null; // (a car or a tank takes its hits without a flinch)
        entry.fired = false;
        continue;
      }
      f.release?.();
      // its body from its brain: where it went this frame, at whom, what hit it
      const hit = entry.hit ? [entry.hit.x - p.x, entry.hit.z - p.z] : null;
      const out = entry.mind.step(dt, { e, you: p.dead ? null : { x: p.x, y: p.y + (p.mode === 'vehicle' ? 1.5 : ROBOT.height * 0.6), z: p.z }, hit, fired: entry.fired });
      entry.hit = null;
      entry.fired = false;
      if (e.dead) {
        if (!entry.boomed) {
          entry.boomed = true;
          effects.boom(e.x, e.y + e.h * 0.4, e.z, e.boss ? 16 : 9);
        }
        f.gesture?.(null);
        f.look?.(null);
        f.play('dead', { fall: out.fall });
        f.group.visible = (e.gone ?? 0) < 3;
      } else {
        f.play(out.state, { speed: out.speed, side: out.side, aim: out.aim });
        f.look?.(out.look ? { x: out.look.x, y: out.look.y + 2, z: out.look.z } : null);
        f.gesture?.(out.gesture?.name ?? null, out.gesture ?? {});
        f.brace?.(out.brace);
        if (out.recoil) f.recoil?.();
      }
      f.update(dt);
      // the flash at its gun, as it holds it now
      if (out.recoil && !e.dead && f.muzzle?.(foeMuzzle)) effects.spark(foeMuzzle.x, foeMuzzle.y, foeMuzzle.z);
    }
    for (const [id, entry] of foes) {
      if (seen.has(id)) continue;
      if (entry.figure) {
        scene.remove(entry.figure.group);
        // (its own skeleton's bone texture; its maps stay for the next of its kind)
        entry.figure.group.traverse((o) => o.isSkinnedMesh && o.skeleton?.dispose());
        entry.figure.dispose();
      }
      foes.delete(id);
    }
    // the fighting's light, and energon lying about
    effects.bolts(sim.shots);
    const lying = sim.pickups.filter((k) => !k.mission || k.mission === sim.missions.active);
    effects.pickups(
      lying.filter((k) => k.kind !== 'matrix'),
      clock,
    );
    // the Matrix of Leadership, its own model, turning and glowing where it lies
    const matrix = lying.find((k) => k.kind === 'matrix' && !k.taken);
    if (matrix && !matrixModel.loading) {
      matrixModel.loading = makeThing('matrix').then((m) => {
        m.traverse((o) => {
          if (!o.isMesh || !o.material) return;
          o.material = o.material.clone();
          o.material.emissive = new THREE.Color('#7fd8ff');
          o.material.emissiveIntensity = 1.3;
        });
        m.scale.multiplyScalar(3.6);
        matrixModel.object = m;
        scene.add(m);
      });
    }
    matrixLight.intensity = 0;
    if (matrixModel.object) {
      matrixModel.object.visible = !!matrix;
      if (matrix) {
        matrixModel.object.position.set(matrix.x, (matrix.y ?? 0) + 3.4 + Math.sin(clock * 1.8) * 0.3, matrix.z);
        matrixModel.object.rotation.y = clock * 1.2;
        // (where it hung in the model: a metre up in its own frame, 3.6 times the size)
        matrixLight.position.copy(matrixModel.object.position);
        matrixLight.position.y += 3.6;
        matrixLight.intensity = 900;
      }
    }
    effects.update(dt);
    // where the mission wants you
    const hud = view.hud;
    beacon.visible = !!hud?.target;
    if (hud?.target) {
      beacon.position.set(hud.target.x, sim.world.floorAt(hud.target.x, hud.target.z, 200, 300), hud.target.z);
      // (over a Decepticon, a thin shaft from above his head, not round him)
      beacon.scale.set(hud.target.foe ? 0.3 : 1, 1, hud.target.foe ? 0.3 : 1);
      if (hud.target.foe) beacon.position.y += 14;
      beaconMat.opacity = 0.22 + 0.12 * Math.sin(clock * 3);
    }
    const m = hud?.drive;
    gates.count = 0;
    if (m) {
      m.gates.forEach((g, i) => {
        if (i < m.next) return;
        gp.set(g.x, 9, g.z);
        gq.setFromEuler(new THREE.Euler(0, i + 1 < m.gates.length ? Math.atan2(m.gates[i + 1].x - g.x, m.gates[i + 1].z - g.z) : 0, 0));
        gs.setScalar(g.r * (i === m.next ? 1 + 0.05 * Math.sin(clock * 6) : 0.8));
        gates.setMatrixAt(gates.count++, gm.compose(gp, gq, gs));
      });
      gates.instanceMatrix.needsUpdate = true;
    }
    stage?.update(clock, dt, camera, sim);
    lampsOf(stage?.lamps);
    others.update(view.travellers ?? [], clock, dt);
    happened.hitMe = null;
    happened.fired = false;
    happened.won = false;
    placeCamera(sim, view, dt);
    // An area being set is behind the bridge's light (GameWorld's fade,
    // opaque by then): no frame is drawn till it's ready. A frame drawn
    // half way made shaders in the middle of it, for what's still in the
    // scene under the new area's lights (5 crossing to Kaon, 4 to the
    // base), which the warm-up makes a slice at a time instead.
    if (setting) return;
    stage?.followShadow?.(p);
    ground?.update();
    // (the shade follows the area's light; what's come in since, taken on now and then)
    lightsOf();
    house.follow({ adopt: houseFrames++ % 60 === 0 });
    // (counted over the whole frame, the post's passes and all, for info())
    during(() => {
      renderer.info.reset();
      post.render(size.w, size.h);
      drawn.calls = renderer.info.render.calls;
      drawn.triangles = renderer.info.render.triangles;
    });
  };

  return {
    camera,
    scene,
    // (for the QA scripts: this area's floor light)
    get ground() {
      return import.meta.env.DEV ? ground : null;
    },
    setArea,
    get loading() {
      return loading;
    },
    render,
    // what just happened, as light
    events(list) {
      for (const e of list) {
        if (e.type === 'hit') {
          effects.hit(e.x, e.y, e.z, true);
          // (the one hit flinches, and goes over that way if it's beaten)
          const foe = foes.get(e.id);
          if (foe) foe.hit = { x: e.x, z: e.z };
        } else if (e.type === 'hitMe') {
          effects.hit(e.x, e.y, e.z, false);
          jolt(0.6);
          happened.hitMe = { x: e.x, z: e.z };
        } else if (e.type === 'enemyFire') {
          const foe = foes.get(e.id);
          if (foe) foe.fired = true;
        } else if (e.type === 'complete') happened.won = true;
        else if (e.type === 'ram') {
          jolt(1.6);
          feel.hitstop(90);
        } else if (e.type === 'land') {
          if (e.mode !== 'vehicle') landing.kick(e.speed * 0.05);
          else jolts.landed = Math.max(jolts.landed, e.speed);
        } else if (e.type === 'bump') jolts.hit = Math.max(jolts.hit, Math.min(1, e.speed / 24));
        else if (e.type === 'kill') {
          jolt(e.boss ? 2.4 : 0.5);
          feel.hitstop(e.boss ? 90 : 60);
        }
        else if (e.type === 'fire' && e.mode === 'robot') {
          for (const sh of e.shots) effects.spark(sh.x, sh.y, sh.z); // the muzzle's flash
          happened.fired = true;
        }
        else if (e.type === 'pickup') effects.boom(e.x, (e.y ?? 0) + 1, e.z, 2.5);
      }
    },
    // (the canvas is the runtime's to size: this is the camera's and the post's)
    resize(w, h) {
      size.w = Math.max(1, Math.round(w));
      size.h = Math.max(1, Math.round(h));
      camera.aspect = size.w / size.h;
      camera.updateProjectionMatrix();
    },
    // (an area is readied as it's set: this is the wait for the one in hand)
    precompile: () => loading,
    // the runtime's governor: a level, a step softer through the post (./qualityStep.js)
    lowerQuality(level) {
      post.sharpness = sharpnessAt(level, { held: holdsSharp() });
    },
    // the hitstop's clock (GameWorld steps the game by feel.step) and the knocks
    feel,
    knock(force, at) {
      knocks.onHit(force, at);
    },
    // the feel's numbers, for the ?debug panel
    tune: () => [...feelGroups(feel), ...impactGroups(knockRules), ...rideFeelGroups(rideFeel), ...springGroups(landing, 'landing')],
    // the gun's muzzle as the robot holds it now (for where his shots start)
    muzzle: () => (player.robot?.group.visible && player.robot.muzzle?.(muzzleAt) ? [muzzleAt.x, muzzleAt.y, muzzleAt.z] : null),
    info: () => ({ ...drawn, area: areaId }),
    // (for scripts/cybertron-cost.mjs, in development: what the chip holds)
    cost: () => (import.meta.env.DEV ? costOf(renderer, scene, drawn) : null),
    dispose() {
      generation++;
      disposed = true;
      clearArea();
      endChange('robot');
      player.warm?.dispose();
      if (matrixModel.object) {
        scene.remove(matrixModel.object);
        matrixModel.object.traverse((o) => o.isMesh && o.material?.dispose?.());
      }
      player.robot?.dispose();
      others.dispose();
      effects.dispose();
      loose?.dispose();
      knocks.dispose();
      beaconGeo.dispose();
      beaconMat.dispose();
      gateGeo.dispose();
      gateMat.dispose();
      room.dispose();
      skyEnv?.dispose();
      pmrem.dispose();
      post.composer?.dispose?.();
      // (the renderer stays the runtime's, as it was lent)
      renderer.shadowMap.enabled = lent.shadows;
      renderer.shadowMap.type = lent.shadowType;
    },
  };
}
