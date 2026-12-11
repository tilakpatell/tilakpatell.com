// cruiser.js on the node renderer: the same cruiser, the same exports
// (prefetch, and build({ rich, coarse }) → the same result), its materials
// node materials with the same settings and flags: the cel materials
// MeshToonNodeMaterials on the same ramp, Morty from
// rickmorty/portal/meshyCastNodes.js, the street (./cruiserStreet.js) and
// the flume (./cruiserFlume.js) shared, on node materials (their shaders
// ./cruiserNodesFlume.js’s), the kit from ../kitNodes.js (so the
// galaxy frees what this made with kitNodes’s freeKit, not kit.js’s). The
// shaders (the ink line, Morty’s cel snap, the portal, the dusk sky and the
// dome) are line for line in TSL in ./cruiserNodesParts.js, split off to
// keep this file under the size the rules allow. What differs on the node
// renderer: the portal’s and the sky’s uniforms are nodes (on
// `material.uniforms`, and the portal’s still on `portal.u`, so `.value`
// writes them as before), and a ShaderMaterial took no fog, so those two
// take none.
//
// Rick's space cruiser, the classic one: you're Rick, at the wheel, and
// Morty rides beside you. Drawn the way the show draws it: flat colours with
// barely a shadow, and a bold dark ink line round everything (Morty's own
// texture is snapped to his flat colours, so he looks drawn, not painted).
// Your arms, in a lab coat's sleeves (./cruiserHands.js, shared): both
// hands round the wheel's rim at nine and three as you wait; in flight the
// right round the throttle (the gun in its cradle), each following what it
// holds as you fly. The grey hood runs away in front of you with its
// two orange stripes and the headlights up on their stalks, under the bubble
// of the glass dome; on the dash, a few big knobs, a little screen of
// squiggles, a can in the holder and a hank of wires, and the finer things
// of ./cruiserDetail.js (shared, on this file's node materials and kit):
// seams and bolts, toggles under guards, lamps, a scope and gauges that read
// the flight, the throttle between the seats. You're
// hovering over the street outside the Smiths' house at dusk. Going: your
// right hand drops off the wheel for the portal gun at your hip, raises it
// and fires, the portal opens in the air ahead, Morty panics, the gun goes
// back down and you floor it, the houses stream past, the swirl fills the
// glass, and the green flash; or on into the flume while the universe is made.
//
// The cruiser's floor is y = 0, its nose down −z; units are metres.

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { createMeshyCast } from '../../rickmorty/portal/meshyCastNodes';
import { glowSprite, painted, rng, roundedBox, screen, tubeAlong } from '../kitNodes';
import { clamp01, smooth } from '../timeline';
import { gltfLoader } from '../../../lib/three/gltf';
import { cel, domeMaterial, drawnSkin, duskSky, flatRamp, ink, portalDisc, portalGun } from './cruiserNodesParts';
import { WHEEL, cruiserDetail } from './cruiserDetail';
import { onRim, riderArms } from './cruiserHands';
import { cruiserCrew, mateIds, seatMate } from './cruiserMate';
import { cruiserFlume, flumeAt } from './cruiserFlume';
import { flumeLook, windowGlow } from './cruiserNodesFlume';
import { STREET_FILES, cruiserStreet } from './cruiserStreet';

const EYE = [-0.36, 1.42, 0.38];
const HOVER = 3.4; // how high over the street the cruiser hangs
const PORTAL_Z = -38; // where the portal opens, ahead

// Rick's, for your own arms
const COAT = 0xe6eaec;
const SHIRT = 0x9fd0e6;
const SKIN = 0xf0d6bf;
// Morty's, for your arms when he has the wheel
const TEE = 0xf4e45c;
const MORTY_SKIN = 0xf6c8a8;
// where the gun's grip sits from the fist's (./cruiserHands.js's grip; the
// left hand's place on the wheel is ./cruiserDetail.js's WHEEL.hold)
const GUN_GRIP = new THREE.Vector3(0.015, 0, -0.015);

export function prefetch() {
  for (const f of ['/games/meshy/morty.glb', '/games/meshy/morty-sit.glb', '/games/meshy/morty-walk.glb', ...STREET_FILES])
    fetch(f).catch(() => {});
}

// a model from a folder, or null
const loader = gltfLoader();
const loadModel = (url) => loader.loadAsync(url).then((g) => g.scene).catch(() => null);

export async function build({ rich, coarse, reduced = false, crew: who = null }) {
  const crew = cruiserCrew(who);
  const inside = new THREE.Group();
  const outside = new THREE.Group();
  const r = rng(13);
  const disposers = [];

  // ── the cruiser: toon materials ──
  const M = {
    hull: cel(0xbcc4c9),
    hullDark: cel(0x939ca3),
    stripe: cel(0xf0a238),
    dash: cel(0x6b737a),
    dashTop: cel(0x585f66),
    seat: cel(0x9a6440),
    seatDark: cel(0x6e4429),
    black: cel(0x2b2b33),
    chrome: cel(0xdfe5e8),
    red: cel(0xe0453a),
    yellow: cel(0xf2d14a),
    blue: cel(0x4a8fe0),
    can: cel(0xd9d4c6),
    lamp: cel(0xfff3b0, { emissive: new THREE.Color(0xfff0a0), emissiveIntensity: 1.4 }),
    coat: cel(COAT),
    shirt: cel(SHIRT),
    skin: cel(SKIN),
    tee: cel(TEE),
    mortySkin: cel(MORTY_SKIN),
    gun: cel(0xdfe6e8),
    gunDark: cel(0x8d979e),
    green: new MeshBasicNodeMaterial({ color: 0x9dff5a, toneMapped: false }),
    bulb: new MeshBasicNodeMaterial({ color: 0xe6fff4, transparent: true, opacity: 0.28, depthWrite: false }),
    wire: [cel(0xe0453a), cel(0x3f8fd8), cel(0xf2d14a), cel(0x3a3a3a)],
  };
  Object.values(M)
    .flat()
    .forEach((m) => disposers.push(m));

  const ship = new THREE.Group();
  inside.add(ship);

  // the hood: the top front of the saucer, running away and down from the
  // rim of the cabin (you sit above it, so its ink line draws round it)
  const HOOD = { y: 0.6, rx: 2.4, ry: 0.42, rz: 2.8 };
  const hood = new THREE.Mesh(new THREE.SphereGeometry(1, 72, 36, Math.PI * 1.04, Math.PI * 0.92, 0.5, 1.25), M.hull);
  hood.scale.set(HOOD.rx, HOOD.ry, HOOD.rz);
  hood.position.set(0, HOOD.y, 0.12);
  ship.add(hood);
  // its two orange stripes, laid on it
  for (const sx of [-1, 1]) {
    const stripe = new THREE.Mesh(new THREE.SphereGeometry(1.006, 6, 30, Math.PI * 1.5 + sx * 0.13 - 0.04, 0.08, 0.5, 1.0), M.stripe);
    stripe.scale.copy(hood.scale);
    stripe.position.copy(hood.position);
    ship.add(stripe);
  }
  // the rim round the cabin, where the dome sits
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.065, 12, 72), M.hullDark);
  rim.rotation.x = Math.PI / 2;
  rim.scale.set(1.16, 1.24, 1);
  rim.position.set(0, 0.97, 0.12);
  ship.add(rim);
  // the inside of the tub, and its floor
  const tubIn = new THREE.Mesh(new THREE.CylinderGeometry(1.14, 0.95, 0.97, 48, 1, true), cel(0x7c858c, { side: THREE.BackSide }));
  disposers.push(tubIn.material);
  tubIn.scale.set(1, 1, 1.07);
  tubIn.position.set(0, 0.485, 0.12);
  tubIn.userData.noInk = true;
  ship.add(tubIn);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1.0, 40), M.black);
  floor.rotation.x = -Math.PI / 2;
  floor.scale.set(1, 1.1, 1);
  floor.position.set(0, 0.02, 0.12);
  floor.userData.noInk = true;
  ship.add(floor);

  // the headlights, up on their stalks at the front of the hood
  const onHood = (x, t) => {
    // a point on the hood at height angle t (0 top, π/2 the widest), x across
    const rr = Math.sin(t);
    const zz = -Math.sqrt(Math.max(0, rr * rr - (x / HOOD.rx) ** 2)) * HOOD.rz + 0.12;
    return new THREE.Vector3(x, HOOD.y + HOOD.ry * Math.cos(t), zz);
  };
  for (const sx of [-1, 1]) {
    const base = onHood(sx * 0.95, 1.3);
    const stalk = new THREE.Mesh(
      tubeAlong(
        [
          [base.x, base.y - 0.05, base.z + 0.05],
          [base.x, base.y + 0.16, base.z - 0.02],
          [base.x, base.y + 0.26, base.z - 0.16],
        ],
        0.04,
        { segs: 10, radial: 8 },
      ),
      M.hullDark,
    );
    ship.add(stalk);
    const lampCan = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.22, 20), M.hull);
    lampCan.rotation.x = Math.PI / 2;
    lampCan.position.set(base.x, base.y + 0.28, base.z - 0.26);
    ship.add(lampCan);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.11, 20), M.lamp);
    lens.position.set(base.x, base.y + 0.28, base.z - 0.372);
    lens.rotation.y = Math.PI;
    lens.userData.noInk = true;
    ship.add(lens);
    const beam = glowSprite('#fff2b0', 1.1, 0.4);
    beam.position.set(base.x, base.y + 0.28, base.z - 0.5);
    ship.add(beam);
  }

  // ── the dash: a curved panel round the front of the cabin, facing you ──
  const DASH = { r: 0.98, y: 0.76, h: 0.3, z: 0.12 };
  const dash = new THREE.Mesh(new THREE.CylinderGeometry(DASH.r, DASH.r * 1.04, DASH.h, 48, 1, true, Math.PI * 0.64, Math.PI * 0.72), cel(0x6b737a, { side: THREE.BackSide }));
  disposers.push(dash.material);
  dash.position.set(0, DASH.y, DASH.z);
  dash.userData.noInk = true;
  ship.add(dash);
  const dashTop = new THREE.Mesh(new THREE.RingGeometry(0.74, DASH.r + 0.02, 48, 1, Math.PI * 1.14, Math.PI * 0.72), M.dashTop);
  dashTop.rotation.x = -Math.PI / 2;
  dashTop.position.set(0, DASH.y + DASH.h / 2 + 0.005, DASH.z);
  dashTop.userData.noInk = true;
  ship.add(dashTop);
  const dashLip = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.022, 8, 48, Math.PI * 0.72), M.black);
  dashLip.rotation.set(Math.PI / 2, 0, Math.PI * 1.14);
  dashLip.position.set(0, DASH.y + DASH.h / 2 + 0.01, DASH.z);
  ship.add(dashLip);
  // big knobs and buttons, in flat colours: `a` runs round from straight ahead
  const onDash = (a, y, inset = 0) => new THREE.Vector3(Math.sin(a) * (DASH.r - inset), y, DASH.z - Math.cos(a) * (DASH.r - inset));
  // turned to face the middle of the cabin
  const facing = (obj, y) => obj.lookAt(0, y, DASH.z);
  const knob = (mat, a, y, rad) => {
    const k = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad * 1.12, 0.05, 20), mat);
    k.position.copy(onDash(a, y, 0.02));
    facing(k, y);
    k.rotateX(Math.PI / 2);
    ship.add(k);
    return k;
  };
  knob(M.red, 0.2, 0.79, 0.04);
  knob(M.yellow, 0.33, 0.8, 0.03);
  knob(M.blue, 0.45, 0.79, 0.034);
  knob(M.chrome, -0.62, 0.79, 0.03);
  knob(M.red, -0.72, 0.8, 0.022);
  for (let i = 0; i < 6; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.026, 0.02), [M.red, M.yellow, M.blue][i % 3]);
    const a = 0.16 + i * 0.055;
    b.position.copy(onDash(a, 0.69, 0.01));
    facing(b, 0.69);
    ship.add(b);
  }
  // Rick's screen: squiggles, a sine, a counter
  const scr = screen(
    0.2,
    0.12,
    (g, w, h, t) => {
      g.fillStyle = '#0c2a14';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#8cff6a';
      g.lineWidth = 3;
      g.beginPath();
      for (let x = 0; x <= w; x += 4) {
        const y = h * 0.5 + Math.sin(x * 0.07 + t * 5) * h * 0.18 + Math.sin(x * 0.19 - t * 9) * h * 0.06;
        if (x === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.stroke();
      g.fillStyle = '#8cff6a';
      g.font = `bold ${Math.round(h * 0.2)}px monospace`;
      g.fillText(`C-137 ${(Math.floor(t * 13) % 1000).toString().padStart(3, '0')}`, 8, h * 0.24);
      g.strokeStyle = '#1b1424';
      g.lineWidth = 6;
      g.strokeRect(0, 0, w, h);
    },
    { px: 192, fps: 15, glow: 1.2 },
  );
  const scrA = -0.1;
  scr.mesh.position.copy(onDash(scrA, 0.78, 0.012));
  scr.mesh.lookAt(0, 0.78, DASH.z);
  ship.add(scr.mesh);
  // a can in the holder, and a hank of wires hanging under the dash
  const can = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.033, 0.12, 16), M.can);
  can.position.set(0.16, 0.97, -0.6);
  ship.add(can);
  const canBand = new THREE.Mesh(new THREE.CylinderGeometry(0.0335, 0.0335, 0.05, 16), M.red);
  canBand.position.set(0.16, 0.97, -0.6);
  ship.add(canBand);
  for (let i = 0; i < 4; i++) {
    const x = -0.05 + i * 0.05;
    const w = new THREE.Mesh(
      tubeAlong(
        [
          [x + 0.2, 0.62, -0.78],
          [x + 0.2 + (r() - 0.5) * 0.1, 0.42, -0.66],
          [x + 0.2 + (r() - 0.5) * 0.15, 0.36, -0.52],
          [x + 0.2 + (r() - 0.5) * 0.1, 0.46, -0.4],
        ],
        0.006,
        { segs: 16, radial: 6 },
      ),
      M.wire[i],
    );
    ship.add(w);
  }

  // the wheel, before you: click it to go
  const wheel = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.022, 16, 48), M.black);
  wheel.add(ring);
  for (let i = 0; i < 3; i++) {
    const sp = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.022, 0.016), M.hullDark);
    sp.position.x = 0.075;
    const arm = new THREE.Group();
    arm.rotation.z = Math.PI / 2 + (i * Math.PI * 2) / 3;
    arm.add(sp);
    wheel.add(arm);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.04, 16), M.red);
  hub.rotation.x = Math.PI / 2;
  wheel.add(hub);
  wheel.scale.setScalar(0.8);
  // (pulled back along its column as the nose comes up: WHEEL_AT, COLUMN)
  const WHEEL_AT = new THREE.Vector3(EYE[0], WHEEL.y, WHEEL.z);
  const COLUMN = new THREE.Vector3(0, Math.sin(WHEEL.lean), Math.cos(WHEEL.lean));
  wheel.position.copy(WHEEL_AT);
  wheel.rotation.x = -WHEEL.lean;
  ship.add(wheel);
  // (from behind the hub down into the dash, along the way the wheel faces)
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, WHEEL.column, 16), M.hullDark);
  column.position.copy(WHEEL_AT).addScaledVector(COLUMN, -(0.02 + WHEEL.column / 2));
  column.rotation.x = -WHEEL.lean - Math.PI / 2;
  ship.add(column);

  // the seats
  const seat = (x) => {
    const g = new THREE.Group();
    const base = new THREE.Mesh(roundedBox(0.5, 0.14, 0.5, 0.05), M.seat);
    base.position.set(0, 0.42, 0.42);
    const back = new THREE.Mesh(roundedBox(0.5, 0.62, 0.13, 0.05), M.seat);
    back.position.set(0, 0.78, 0.72);
    back.rotation.x = -0.18;
    const stitch = new THREE.Mesh(roundedBox(0.36, 0.42, 0.02, 0.01), M.seatDark);
    stitch.position.set(0, 0.8, 0.645);
    stitch.rotation.x = -0.18;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.36, 10), M.black);
    post.position.set(0, 0.18, 0.45);
    g.add(base, back, stitch, post);
    g.position.x = x;
    return g;
  };
  ship.add(seat(0.36), seat(EYE[0]));
  // the finer things: the dash's seams, switches, lamps, scope and gauges, the throttle, the hood's lines
  const basic = (o) => new MeshBasicNodeMaterial(o);
  const kit = { painted, roundedBox, screen, tubeAlong };
  const detail = cruiserDetail({ ship, M, cel, basic, kit, ink, dash: { DASH, onDash }, hood: { HOOD, onHood }, wheel, rich });
  disposers.push(...detail.materials);

  // ── beside you: Morty, or Rick when Morty drives, or a second Rick (./cruiserMate.js) ──
  const cast = createMeshyCast();
  if (crew.mate) await cast.load(null, mateIds(crew.mate), { clips: ['sit', 'walk'] });
  const mate = crew.mate ? seatMate({ ship, cast, id: crew.mate, drawnSkin, disposers }) : null;
  disposers.push({ dispose: () => cast.dispose() });

  // ── your arms, in the lab coat (./cruiserHands.js) ──
  const { arms, grip: closeOn, aim, pose } = riderArms({ ship, M, kit, eye: EYE, who: crew.driver });
  const gun = portalGun(M);
  // the gun: in the right hand, its grip in the fist (the barrel along the
  // knuckles, its top to the thumb); in its cradle on the dash in flight; or
  // at your hip, out of sight, while both hands are on the wheel
  let gunAt = null;
  const holster = (at) => {
    if (at === gunAt) return;
    gunAt = at;
    (at === 'dock' ? detail.dock : arms.r.hand).add(gun);
    gun.visible = at !== 'hip';
    gun.scale.setScalar(1.25);
    gun.rotation.set(0, 0, at === 'dock' ? 0 : -Math.PI / 2);
    if (at === 'dock') gun.position.set(0, -0.0375, -0.075);
    else gun.position.copy(arms.r.hand.userData.grip).add(GUN_GRIP);
  };
  holster('hip');
  // the hands round the rim, at nine and three, sliding along it half as far
  // as the wheel turns (a hand that turned all the way with it would come
  // over the top, its forearm along the rim); the rim's middle there, along
  // it, and the way the back of the hand faces (./cruiserHands.js's onRim)
  const barAt = new THREE.Vector3();
  const barAlong = new THREE.Vector3();
  const barBack = new THREE.Vector3();
  const onWheel = (a, at, roll) => {
    onRim(wheel, at - wheel.rotation.z * 0.5, barAt, barAlong, barBack);
    closeOn(a, barAt, barAlong, barBack, roll);
  };
  onWheel(arms.l, WHEEL.hold, 0);
  // the gun hand's places: at the hip (below the view, where the gun waits),
  // and up and aimed at the street ahead
  const HIP = { w: new THREE.Vector3(-0.02, 0.74, 0.1), dir: new THREE.Vector3(0.1, -0.5, -1).normalize() };
  const AIM = { w: new THREE.Vector3(-0.08, 1.16, -0.1), dir: new THREE.Vector3(0.02, 0.05, -1).normalize() };
  // The right hand's launch, pose to pose (ms): off the wheel and down for
  // the gun at the hip, up and aimed, fired (its kick at `fire`), held while
  // the portal opens, down again, and onto the throttle to floor it.
  const RIGHT = { take: 150, up: 320, fire: 330, lower: 860, stow: 1060, lever: 1380 };
  // a pose taken of the right arm, and two of them blended (the wrist
  // between, the hand's turn between, the elbow's way between)
  const shape = () => ({ w: new THREE.Vector3(), q: new THREE.Quaternion(), pole: new THREE.Vector3() });
  const take = (a, s) => (s.w.copy(a.hand.position), s.q.copy(a.hand.quaternion), s.pole.copy(a.pole), s);
  const from = shape();
  const to = shape();
  const blendW = new THREE.Vector3();
  const blend = (a, k) => {
    a.hand.quaternion.slerpQuaternions(from.q, to.q, k);
    a.pole.lerpVectors(from.pole, to.pole, k).normalize();
    pose(a, blendW.lerpVectors(from.w, to.w, k));
  };
  const rw = new THREE.Vector3();
  const rd = new THREE.Vector3();
  const tipAt = new THREE.Vector3();
  const sense = { throttle: 0, boost: 0, turn: 0, climb: 0, roll: 0, reduced };
  let squeeze = 0;

  // the dome: a bubble of glass, faintly cyan, white where it turns away
  const domeMat = domeMaterial();
  disposers.push(domeMat);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.0, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
  dome.scale.set(1.04, 0.95, 1.2);
  dome.position.set(0, 0.95, 0.12);
  dome.renderOrder = 10;
  ship.add(dome);
  // two highlights painted on the glass, as the show does
  const shine = new MeshBasicNodeMaterial({ color: 0xffffff, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide });
  disposers.push(shine);
  for (const [a, w] of [[0.9, 0.05]]) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(1.003, 32, 4, Math.PI * 1.55 + a * 0.3, 0.6, 0.55 + w, 0.035), shine);
    s.scale.copy(dome.scale);
    s.position.copy(dome.position);
    s.renderOrder = 11;
    ship.add(s);
  }

  // ink round everything but the glass and the screen
  const inkMat = ink(ship, 0.0105, { skip: (o) => o.userData.noInk || o.userData.fine || o === dome || o.material === shine || o === scr.mesh || o.material === M.bulb });
  disposers.push(inkMat);

  // ── light: dusk ──
  // (near-white, so the lab coat reads white; the dusk is outside)
  const hemi = new THREE.HemisphereLight(0xf2f2ff, 0x6a6478, 1.9);
  const sun = new THREE.DirectionalLight(0xffe6cc, 1.6);
  sun.position.set(1.5, 2.5, 4);
  // Rick's phosphor scope lights the adjacent knobs and lip of the dash.
  // The dome still admits the sky, while the footwell stays out of reach.
  const scopeGlow = new THREE.PointLight(0x94f38b, 0.14, 0.68, 2);
  scopeGlow.position.copy(scr.mesh.position);
  scopeGlow.position.y += 0.08;
  scopeGlow.position.z += 0.11;
  const green = new THREE.PointLight(0x8cff6a, 0, 30, 1.2);
  green.position.set(0, 1.4, -4);
  inside.add(hemi, sun, scopeGlow, green);

  // ── outside: the street at dusk (./cruiserStreet.js, shared, on this file's node materials) ──
  const { street, show: showStreet } = await cruiserStreet({
    outside, cel, ramp: flatRamp(), ink, loadModel, glowSprite, rich, coarse, r, disposers, hover: HOVER, sky: duskSky(), lit: windowGlow, basic,
  });

  // the portal, and the shot that opens it
  const portal = portalDisc();
  portal.mesh.position.set(0, 1.4, PORTAL_Z);
  portal.mesh.visible = false;
  outside.add(portal.mesh);
  disposers.push(portal.mesh.material);
  // and the flume past it (./cruiserFlume.js, its materials ./cruiserNodesFlume.js's)
  const flume = cruiserFlume({ y: 1.4, look: flumeLook() });
  outside.add(flume.group);
  disposers.push(flume);
  const dive = { in: 0, cut: null };
  const shot = glowSprite('#9dff6e', 0.9, 1);
  shot.visible = false;
  outside.add(shot);
  const shotFrom = new THREE.Vector3();
  // the gun's flash as it fires
  const muzzle = glowSprite('#b8ff7a', 0.22, 0);
  gun.userData.tip.add(muzzle);

  return {
    inside,
    outside,
    // the cabin rig's handles, as ./cruiser.js's
    rig: { key: sun, hemi, practicals: [scopeGlow] },
    eye: EYE,
    rest: [-0.06, -0.24],
    restShare: 1, // (cruiser.js's)
    range: [1.5, 0.5],
    hfov: 90,
    vmin: 56,
    vmax: 98,
    envIntensity: 0.15,
    flash: '#b4f36c',
    glance: -0.8, // over at Morty
    rumble: 0.6,
    triggers: [wheel],
    launch() {},
    update(dt, t, { launching, t: lt, plan, throttle, fly = null, cruise = null, cruised = false }) {
      scr.tick(t);
      // beside you: sat up, glancing over, hands on the knees; arms up as you go
      mate?.update(t, { launching, lt });
      // flown from the seat (the map's `fly`): the wheel over with the turn
      // and the roll and back along its column as the nose comes up, the
      // throttle forward with the speed and past its stop with the boost
      // (in the launch, the throttle alone, your hand on the gun)
      if (fly) Object.assign(sense, fly);
      else Object.assign(sense, { throttle: launching ? throttle : 0, boost: 0, turn: 0, climb: 0, roll: 0 });
      detail.update(t, sense);
      wheel.rotation.z = -Math.min(1, Math.max(-1, sense.turn * 0.7 + sense.roll * 0.6)) * 0.6;
      wheel.position.copy(WHEEL_AT).addScaledVector(COLUMN, sense.climb * 0.03);
      // your hands on them: a slow settle of each grip round its bar and a
      // tighter one on the boost (both still with reduced motion)
      const settle = reduced ? 0 : Math.sin(t * 0.9) * 0.025 + Math.sin(t * 2.3 + 1) * 0.01;
      squeeze += ((reduced ? 0 : sense.boost) - squeeze) * Math.min(1, dt * 6);
      onWheel(arms.l, WHEEL.hold, settle - squeeze * 0.1);
      // the right: on the throttle in flight; in the launch, off the wheel
      // for the gun, the shot, and onto the throttle; else on the wheel at three
      const L = launching ? lt : -1;
      holster(fly ? 'dock' : L > RIGHT.take && L < RIGHT.stow ? 'hand' : 'hip');
      const kick = launching ? Math.max(0, 1 - Math.abs(lt - RIGHT.fire) / 160) * (lt > RIGHT.fire - 30 ? 1 : 0) : 0;
      const place = (kind, s) => {
        if (kind === 'wheel') onWheel(arms.r, Math.PI - WHEEL.hold, -settle * 0.6);
        else if (kind === 'lever') {
          detail.lever.handle(barAt, barAlong, barBack);
          closeOn(arms.r, barAt, barAlong, barBack, squeeze * 0.14 - settle * 0.6);
        } else if (kind === 'hip') aim(arms.r, HIP.w, HIP.dir);
        else {
          rw.copy(AIM.w);
          rw.z += kick * 0.035;
          rd.copy(AIM.dir);
          rd.y += kick * 0.25;
          aim(arms.r, rw, rd.normalize());
        }
        return s && take(arms.r, s);
      };
      const step = (a, b, t0, t1) => {
        place(a, from);
        place(b, to);
        blend(arms.r, smooth((L - t0) / (t1 - t0)));
      };
      if (fly || L >= RIGHT.lever) place('lever');
      else if (L < 0) place('wheel');
      else if (L < RIGHT.take) step('wheel', 'hip', 0, RIGHT.take);
      else if (L < RIGHT.up) step('hip', 'aim', RIGHT.take, RIGHT.up);
      else if (L < RIGHT.lower) place('aim');
      else if (L < RIGHT.stow) step('aim', 'hip', RIGHT.lower, RIGHT.stow);
      else step('hip', 'lever', RIGHT.stow, RIGHT.lever);
      muzzle.material.opacity = launching ? Math.max(0, 1 - Math.abs(lt - 330) / 120) : 0;
      muzzle.scale.setScalar(0.12 + 0.25 * muzzle.material.opacity);
      if (!launching || lt < 300) {
        gun.userData.tip.getWorldPosition(tipAt);
        shotFrom.copy(tipAt);
      }
      // the shot, then the portal opening
      const fired = launching ? clamp01((lt - 300) / 420) : 0;
      shot.visible = launching && lt > 300 && lt < 760;
      if (shot.visible) shot.position.lerpVectors(shotFrom, portal.mesh.position, smooth(fired));
      const open = launching ? smooth((lt - 700) / 650) : 0;
      portal.mesh.visible = open > 0.001;
      portal.u.open.value = open;
      portal.u.t.value = t;
      const R = 5.2;
      portal.mesh.scale.set(R, R * 1.25, 1);
      // floor it: the street comes at you, the portal with it; and in a
      // cruise on through it into the flume, its far mouth rushing in for the flash
      const d = flumeAt(dive, { launching, lt, plan, cruise, cruised });
      let travel = 0;
      if (launching && d.at > plan.spool) travel = -PORTAL_Z * Math.pow(clamp01((d.at - plan.spool) / (plan.peak - plan.spool)), 2.2);
      showStreet(!d.through);
      flume.update(t, d);
      if (d.through) portal.mesh.visible = false;
      street.position.z = travel;
      // hovering: a slow bob, settling as you go
      street.position.y = -HOVER + Math.sin(t * 1.3) * 0.07 * (1 - throttle) + Math.sin(t * 0.7) * 0.03;
      portal.mesh.position.z = PORTAL_Z + travel;
      // the goo's light on you: the portal's as it comes, the flume's all round
      // (flickering as the rings go by), the far mouth's as it comes
      green.intensity = d.through ? 16 + 10 * d.exit * d.exit + (reduced ? 0 : Math.sin(t * 11) * 2.5) : launching ? 30 * open * (0.3 + 0.7 * throttle) : 0;
      green.position.z = d.through ? -3 : Math.min(-1.5, PORTAL_Z + travel);
    },
    resize(w, h) {
      flume.resize(h);
    },
    dispose() {
      for (const d of disposers) d.dispose?.();
    },
  };
}
