// setpieces.js on the node renderer: the director’s set pieces, the big
// moments that aren’t just traffic (setpieces.js’s header says each): a
// capital ship dropping out of hyperspace and its fight, the DEA’s
// helicopter over the roadblock, the Council’s portals, a comet, a solar
// flare and its coronal mass ejection (cmeNodes.js), and a rift.
//
// What differs on the node renderer: the sprites and the bolts are three’s
// own materials’ node twins, the same settings. The portals’, the rift’s and
// the comet tails’ ShaderMaterials are MeshBasicNodeMaterials with the same
// flags (and the ShaderMaterial’s defaults kept: no fog, one pass), their
// shaders nodes, line for line: the swirl is portalFxNodes.js’s, swirl.js’s
// portal() as nodes; a tail’s vertex shader is its positionNode (the strip
// laid out in the comet’s space, as the GLSL laid it out). The swirl was
// written premultiplied; the node material multiplies by the alpha itself
// where premultipliedAlpha is set, so the colour is divided out first
// (nothing under 0.004 is drawn at all, as before). The uniforms are nodes
// under the GLSL’s names on `material.uniforms`, so the frame code is
// setpieces.js’s, unchanged. STAR_DESTROYER, destroyerSpot and CAPITAL_WAIT
// are setpieces.js’s, copied (setpieces.js reaches GLSL); the capital ship
// waits for its model and takes it in place, as setpieces.js says.
//
// createSetPieces(parent, { small, fleet, solids, engines, tier }) → { destroyer(ship, kind) → { hangar } | null, warm(kind), leave(), cleared(),
//   destroyerHere, targets, solids (its hull: capitalRules.js's), hit(from, to, punch) → hit | null, drain() → events (capitalRules.js's),
//   roadblock(ship, lead) → boolean, chopperHere,
//   portals(points), comet(ship) (from mid up its nucleus Meshy's, as setpieces.js's), flare(star, ship) → { arrives } | null,
//   rift(ship) → boolean, riftAt, riftInside(ship, from), riftDrift(ship, dt), closeRift(), riftNow, riftGulp(k),
//   update(dt, t, camera, ship) → busy, dispose() }
// Everything is in `parent`'s space (the map's).

import * as THREE from 'three';
import { MeshBasicNodeMaterial, MeshStandardNodeMaterial, SpriteNodeMaterial } from 'three/webgpu';
import { abs, attribute, clamp, cross, float, length as lengthOf, max, select, sqrt, uniform, uv, vec3 } from 'three/tsl';
import { device } from '../../lib/device';
import { swirl } from '../../lib/three/portalFxNodes';
import { createFleet } from './glbFleet';
import { flareMap, glowMap } from '../../lib/three/glowMaps';
import { boltGeometry, boltMaterials } from '../../lib/three/bolts';
import { SOLIDS, forward } from './ship';
import { RIFT_R, riftSpot } from './nav';
import { RIFT_QUAD } from './riftLook';
import { riftMaterial } from './riftLookNodes';
import { RIFT_GULP, RIFT_TIME, riftCrossed, riftDrift, riftPhase } from './riftRules';
import { createEjection } from './cmeNodes';
import { JUMP, LENGTH, arrival, arrivalSpot, createCapital, jumpSmear } from './capitalRules';
import { pieceCapitalPose } from '../../lib/combat/pose';
import { upgrade } from './meshyProps';
import { bracketTexture, createHullScars, scarTexture } from '../../lib/three/fx/hullScars';

export const STAR_DESTROYER = LENGTH.destroyer; // map units long

// Where a Star Destroyer drops in by a ship ({ x, y, z, heading }), on
// `side` (1 or −1): capitalRules.js's arrivalSpot (well ahead and a little
// below, the whole of it in the chase camera's frame, further out first
// when something big is there), never inside anything solid. [x, y, z] in
// the map's space, or null with nowhere clear: then it doesn't come.
export const destroyerSpot = (ship, side, solids = SOLIDS) => arrivalSpot(ship, side, solids, STAR_DESTROYER);
// seconds a capital ship whose model is coming waits for it before its stand-in comes instead
export const CAPITAL_WAIT = 20;
// a part's bracket, across, in the part's radii
const BRACKET = 2.0;
// the capital ships' turbolaser bolts, by ship
const BOLT_COLOR = { destroyer: [0.6, 5.5, 1.0], fedcruiser: [0.6, 2.2, 6.5], madrigal: [6.0, 1.4, 0.6] };
const CHOPPER = { len: 1.6, ahead: 22, above: 0.4, stay: 45, climb: 6 }; // map units long; where it hangs; seconds it stays, and climbing away
const FLARE_RISE = 3; // seconds the star swells before the shell leaves it
const FLARE_SPEED = 150; // map units a second the shell runs out at
const RIFT = { r: RIFT_R, life: 20 }; // its radius (nav.js picks where it opens) and how long it holds (riftRules.js times its opening and closing)

// (the flags a ShaderMaterial has without being asked: no fog, one pass)
const shaderLike = (opts) => new MeshBasicNodeMaterial({ fog: false, forceSinglePass: true, ...opts });

// the portal (PORTAL_FRAG, as nodes); the rift's is riftLookNodes.js's
function swirlMaterial(u, seed, tint) {
  const material = shaderLike({ transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide });
  const c = swirl(uv().mul(2.0).sub(1.0).mul(1.22), u.uT, u.uOpen, float(seed));
  material.colorNode = tint(c).div(max(c.a, 0.004));
  material.opacityNode = c.a;
  material.maskNode = c.a.greaterThanEqual(0.004);
  material.uniforms = u;
  return material;
}
const portalMaterial = () => swirlMaterial({ uT: uniform(0), uOpen: uniform(0) }, 7.0, (c) => c.rgb.mul(1.6));

// the comet's tails (TAIL_VERT and TAIL_FRAG, as nodes): a long strip that
// turns to face the camera about its own length, bright at the head, fading
// and widening along it, the edges soft. aAlong: 0 at the head, 1 at the
// tail's end; aSide: −1…1 across
function tailMaterial(u) {
  const material = shaderLike({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const aAlong = attribute('aAlong', 'float');
  const aSide = attribute('aSide', 'float');
  // along the tail (the dust tail curves off to one side as it goes)
  const p = u.uHead.add(u.uDir.mul(aAlong).mul(u.uLength)).add(u.uBend.mul(aAlong).mul(aAlong).mul(u.uLength));
  const across = cross(u.uDir, u.uCam.sub(p));
  const l = lengthOf(across); // (tail() has its own `length`, the tail's)
  const side = select(l.greaterThan(1e-5), across.div(l), vec3(0.0, 1.0, 0.0));
  material.positionNode = p.add(side.mul(aSide).mul(u.uWidth).mul(sqrt(clamp(aAlong, 0.0, 1.0)).mul(0.85).add(0.15)));
  const vAlong = aAlong.toVarying('vAlong');
  const vSide = aSide.toVarying('vSide');
  const ac = clamp(abs(vSide).oneMinus(), 0.0, 1.0);
  const al = clamp(vAlong.oneMinus(), 0.0, 1.0);
  material.colorNode = u.uColor.mul(ac).mul(ac).mul(al).mul(al).mul(u.uFade);
  material.uniforms = u;
  return material;
}

function tail(color, width, length) {
  const SEG = 40;
  const along = [];
  const side = [];
  const index = [];
  for (let i = 0; i <= SEG; i++) {
    along.push(i / SEG, i / SEG);
    side.push(-1, 1);
    if (i < SEG) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((SEG + 1) * 2 * 3), 3));
  g.setAttribute('aAlong', new THREE.Float32BufferAttribute(along, 1));
  g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1));
  g.setIndex(index);
  const mat = tailMaterial({
    uHead: uniform(new THREE.Vector3()),
    uDir: uniform(new THREE.Vector3(1, 0, 0)),
    uBend: uniform(new THREE.Vector3()),
    uCam: uniform(new THREE.Vector3()),
    uLength: uniform(length),
    uWidth: uniform(width),
    uColor: uniform(new THREE.Color(...color)),
    uFade: uniform(0),
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  return mesh;
}

// solids: what's solid where this flies (the map's, as it comes; a star
// system's, in the galaxy), so a capital ship never drops in inside a planet
// (`hulls`: the capital ship's hit shapes, as setpieces.js takes them)
export function createSetPieces(parent, { small = false, fleet = createFleet(), solids = () => SOLIDS, hulls = null, engines = null, tier = device().tier } = {}) {
  const made = [];
  const keep = (x) => (made.push(x), x);
  // (lib/three/glowMaps: light worked out and kept as floats, not painted on a small canvas,
  // so a flash a ship's length across has no steps in it)
  const glow = keep(glowMap());
  const flare = keep(flareMap());

  // the capital ship, built the first time it's wanted; its fight is capitalRules.js's
  let sd = null;
  let sdKind = null; // (which capital ship sd is)
  let sdTop = 0.14; // how high its top is above its middle, as a fraction of its length (its parts sit on it)
  const cap = createCapital({ hulls });
  // the capital ship drawn: its model, or the stand-in built in code till that's here
  const build = (kind) => {
    fleet.want([kind]);
    hulls?.want([kind]);
    dress();
    sd = fleet.make(kind);
    sdKind = kind;
    // (where its top is, in its own unit frame: its parts are marked up there)
    const box = new THREE.Box3().setFromObject(sd.group);
    sdTop = Number.isFinite(box.max.y) && box.max.y > 0.02 ? Math.min(0.35, box.max.y) : 0.14;
    sd.group.visible = false;
    sd.group.rotation.order = 'YXZ'; // (yaw, then its own pitch and roll: it lists as it dies)
    parent.add(sd.group);
    // (its engines alight, engines.js: the model's own nozzles where it has them)
    sd.engine = engines?.add(kind, sd.group, { list: sd.jets?.length ? sd.jets : null, size: sd.size }) ?? null;
  };
  const unbuild = () => {
    if (!sd) return;
    scars?.clear(sd.group);
    sd.group.removeFromParent();
    engines?.remove(sd.engine);
    sd.dispose();
    sd = null;
  };
  // whether `kind` can come now: its model here (a kind that's only ever built
  // needs none) and its hit shapes made, or it's been waited for long enough
  let clock = 0; // seconds of update()
  const asked = new Map(); // kind → the clock when it was first wanted
  const ready = (kind) => {
    const model = !fleet.isModel?.(kind) || fleet.loaded(kind);
    if (model && (!hulls || hulls.get(kind))) return true;
    fleet.want([kind]);
    hulls?.want([kind]);
    if (!asked.has(kind)) asked.set(kind, clock);
    return clock - asked.get(kind) >= CAPITAL_WAIT;
  };
  // the roadblock's helicopter: hanging ahead of you ('here'), then climbing away ('out')
  let chopper = null;
  const hover = { state: null, age: 0, at: new THREE.Vector3(), heading: 0 };
  const sdFlash = new THREE.Sprite(keep(new SpriteNodeMaterial({ map: flare, color: new THREE.Color(2.4, 3.2, 5), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })));
  sdFlash.visible = false;
  parent.add(sdFlash);
  // its parts, marked (blue-white for the shields, amber for the bridge), its bolts, and the blasts as it goes
  const markMats = { shield: keep(new SpriteNodeMaterial({ map: glow, color: new THREE.Color(0.55, 1.0, 2.1), blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true })), bridge: keep(new SpriteNodeMaterial({ map: glow, color: new THREE.Color(2.1, 0.95, 0.3), blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true })) };
  const marks = Array.from({ length: 3 }, () => {
    const m = new THREE.Sprite(markMats.shield);
    m.visible = false;
    parent.add(m);
    return m;
  });
  // a part hurt (sparking) or put out (burning where it stood), one a part
  const fires = Array.from({ length: 3 }, () => {
    const m = new THREE.Sprite(keep(new SpriteNodeMaterial({ map: glow, color: new THREE.Color(2.6, 1.0, 0.25), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })));
    m.visible = false;
    parent.add(m);
    return m;
  });
  // the marks its parts wear and the scars a shot leaves, drawn the first
  // time a capital ship comes (two canvases nobody needs until then)
  let scars = null;
  const dress = () => {
    if (scars) return;
    try {
      const bracket = keep(bracketTexture());
      for (const m of Object.values(markMats)) {
        m.map = bracket;
        m.needsUpdate = true;
      }
      scars = keep(createHullScars({ texture: keep(scarTexture()) }));
    } catch {
      scars = keep(createHullScars()); // (no canvas to draw on: plain marks)
    }
  };
  // a hit of yours left on its hull, where it landed (`r`: capitalRules.js's hit, in the map's space)
  const scar = (r) => {
    if (!scars || !sd || !r.normal || cap.state !== 'here') return;
    // (a splash off its shield while that stands; a part put out leaves the plating burning)
    const [size, life, shield] = r.type === 'shielded' ? [1.1, 0.5, true] : r.down ? [2.4, 12, false] : [0.6, 5, false];
    scars.strike(sd.group, r.at, r.normal, { size, life, shield });
  };
  const boltGeo = keep(boltGeometry(0.07, 1.8)); // (lib/three/bolts: a hot core in its own glow)
  const boltMats = Object.fromEntries(Object.entries(BOLT_COLOR).map(([k, c]) => [k, boltMaterials(new THREE.Color(...c), MeshBasicNodeMaterial).map(keep)]));
  const boltMeshes = Array.from({ length: 12 }, () => {
    const m = new THREE.Mesh(boltGeo, boltMats.destroyer);
    m.visible = false;
    m.frustumCulled = false;
    parent.add(m);
    return m;
  });
  const blastMat = keep(new SpriteNodeMaterial({ map: glow, color: new THREE.Color(5, 2.6, 1.2), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  const blasts = Array.from({ length: 8 }, () => {
    const m = new THREE.Sprite(blastMat.clone());
    made.push(m.material);
    m.visible = false;
    m.userData = { age: 0, size: 1 };
    parent.add(m);
    return m;
  });
  const capEvents = []; // what the fight did since the scene last asked (drain)
  let endFlash = -1; // the blast as it's gone: seconds since, or −1

  // portals, a few at once
  const portalGeo = keep(new THREE.PlaneGeometry(1, 1));
  const portals = Array.from({ length: 4 }, () => {
    const mat = keep(portalMaterial());
    const m = new THREE.Mesh(portalGeo, mat);
    m.visible = false;
    m.userData.age = 0;
    parent.add(m);
    return m;
  });

  // the comet
  const comet = new THREE.Group();
  const head = new THREE.Sprite(keep(new SpriteNodeMaterial({ map: glow, color: new THREE.Color(4, 4.2, 4.6), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })));
  const coma = new THREE.Sprite(keep(new SpriteNodeMaterial({ map: glow, color: new THREE.Color(0.5, 0.9, 1.2), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })));
  const ion = tail([0.45, 0.85, 2.2], 1.6, small ? 70 : 90);
  const dust = tail([1.6, 1.25, 0.8], 4.2, small ? 50 : 65);
  for (const t of [ion, dust]) made.push(t.geometry, t.material);
  comet.add(ion, dust, coma, head);
  // (its nucleus, as setpieces.js's: Meshy's comet from mid up, asked for at the first comet)
  const nucleus = new THREE.Mesh(new THREE.IcosahedronGeometry(0.6, 1), new MeshStandardNodeMaterial({ color: '#4a4640', roughness: 0.95 }));
  nucleus.visible = false;
  comet.add(nucleus);
  const rock = { asked: false, real: false };
  comet.visible = false;
  parent.add(comet);
  const flight = { age: 0, life: 0, from: new THREE.Vector3(), vel: new THREE.Vector3() };

  // the flare: the star's glare, its prominences and the ejection running
  // out from it (cme.js)
  const ejection = createEjection(parent, { small, glow });

  // the rift (riftLookNodes.js), on a quad wider than it is for its haze
  const riftMat = keep(riftMaterial());
  const rift = new THREE.Mesh(keep(new THREE.PlaneGeometry(RIFT_QUAD, RIFT_QUAD)), riftMat);
  rift.visible = false;
  rift.userData = { age: -1, seed: 0.5 };
  parent.add(rift);
  const riftOpen = (age) => riftPhase(age, RIFT.life).open;
  const riftHere = [0, 0, 0];

  const q = new THREE.Quaternion();
  const cam = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const face = (obj, camera) => {
    parent.getWorldQuaternion(q);
    obj.quaternion.copy(q.invert()).multiply(camera.quaternion);
  };

  return {
    // a Star Destroyer drops out of hyperspace ahead of you and a little
    // below, crossing your way with its bow swung toward you. Returns where
    // its TIEs launch from (its belly), or null if one's already here, or
    // its model or hit shapes are still coming (`ready`)
    destroyer(ship, kind = 'destroyer') {
      if (cap.state || !ready(kind)) return null;
      // (nowhere clear of what's solid by you: it doesn't come)
      const spot = arrival(ship, Math.random() < 0.5 ? -1 : 1, solids(), STAR_DESTROYER);
      if (!spot) return null;
      // (the built one until the model's here; another side's ship, made again as this one)
      if (sd && ((!sd.model && fleet.loaded(kind)) || sdKind !== kind)) unbuild();
      if (!sd) build(kind);
      // crossing your path, slowly, its bow swung toward you
      const { heading } = spot;
      const d = cap.arrive(kind, spot.at, heading, { len: LENGTH[kind] ?? LENGTH.destroyer, top: sdTop });
      if (!d) return null;
      sd.group.visible = true;
      sdFlash.visible = true;
      sdFlash.position.set(...cap.at);
      return { hangar: new THREE.Vector3(...d.hangar), heading };
    },
    // the capital ship that may come here (sides.js's `capitalShip`): its
    // model and hit shapes asked for now, so it's ready when the director wants it
    warm(kind) {
      if (kind && !cap.state) ready(kind);
    },
    // and it jumps away (early: the TIEs are all down)
    leave() {
      cap.leave();
      if (hover.state === 'here') hover.age = Math.max(hover.age, CHOPPER.stay);
    },
    // its fighters are all gone: another wave, or it goes (capitalRules.js)
    cleared() {
      cap.cleared();
    },
    // what of it the guns may lock on to (its shield parts, then its bridge)
    get targets() {
      return cap.targets;
    },
    // a shot of yours from `from` to `to` (Vector3s) this frame, worth `punch`:
    // what it hit, or null: { type, part, at (a Vector3), down, left, kind, size, id }
    hit(from, to, punch = 1) {
      if (!cap.here) return null;
      const r = cap.hit([from.x, from.y, from.z], [to.x, to.y, to.z], punch);
      if (!r) return null;
      scar(r);
      return { ...r, at: new THREE.Vector3(...r.at), ...(r.normal ? { normal: new THREE.Vector3(...r.normal) } : {}), kind: cap.kind, size: cap.len * 0.05, id: r.part ? `cap:${r.part}` : null };
    },
    // what the fight did since last asked (capitalRules.js's events)
    drain() {
      return capEvents.splice(0);
    },
    // the DEA's helicopter over the roadblock, ahead of you and facing you
    // (`lead` further on: where the ship will be once the roadblock has its
    // drive down, at speed: hunterRules.js's entryPoint)
    roadblock(ship, lead = 0) {
      if (hover.state) return false;
      if (!chopper) {
        chopper = fleet.make('deachopper');
        parent.add(chopper.group);
      }
      const [fx, fz] = forward(ship.heading);
      hover.at.set(ship.x + fx * (CHOPPER.ahead + lead), ship.y + CHOPPER.above, ship.z + fz * (CHOPPER.ahead + lead));
      hover.heading = ship.heading + Math.PI; // (nose on to you)
      hover.state = 'here';
      hover.age = 0;
      chopper.group.visible = true;
      return true;
    },
    get chopperHere() {
      return hover.state === 'here';
    },
    // where the comet's head is, for checking from a browser
    get cometAt() {
      return comet.visible ? head.position.clone() : null;
    },
    get destroyerHere() {
      return cap.here;
    },
    // its hull as its own shapes, where it's drawn, while it's here to hit (setpieces.js's)
    get shapes() {
      const hull = cap.state === 'here' || cap.state === 'dying' ? hulls?.get(cap.kind) : null;
      return hull ? { id: 'cap:hull:0', prefix: 'cap:hull:', hull, pose: pieceCapitalPose(cap), reach: hull.radius * cap.len } : null;
    },
    get solids() {
      return cap.solids;
    },
    get capital() {
      return cap;
    },

    // portals opening at these points (the Council coming through)
    portals(points) {
      points.slice(0, portals.length).forEach((p, i) => {
        const m = portals[i];
        m.position.copy(p);
        m.userData.age = 0;
        m.visible = true;
      });
    },

    // the star flares: its glare swells for FLARE_RISE seconds, then a shell
    // of light runs out from it at FLARE_SPEED. Returns when the shell
    // reaches the ship (seconds from now), or null while one's still going
    flare(star, ship) {
      if (ejection.busy) return null;
      const dist = Math.hypot(ship.x - star.at[0], ship.y - star.at[1], ship.z - star.at[2]);
      const arrives = Math.max(FLARE_RISE, FLARE_RISE + (dist - star.r) / FLARE_SPEED);
      ejection.launch(star, ship, { rise: FLARE_RISE, speed: FLARE_SPEED, reach: Math.max(dist * 1.3, star.r * 6) });
      return { arrives };
    },
    get flareGoing() {
      return ejection.busy;
    },

    // a rift tears open ahead of you and to one side, at your height, if
    // there's room for it clear of anything solid; false if not (or if one's
    // already open)
    rift(ship) {
      if (rift.userData.age >= 0) return false;
      const spot = riftSpot(ship);
      if (!spot) return false;
      rift.position.set(...spot);
      rift.userData = { age: 0, seed: Math.random() };
      rift.scale.setScalar(RIFT.r * 2);
      rift.visible = true;
      return true;
    },
    // where the rift is while it's open, or null
    get riftAt() {
      return rift.visible && rift.userData.age >= 0 ? rift.position : null;
    },
    // the ship's in it (it's open enough, and the ship's inside its ring, or its way this frame from `from`
    // went through it)
    riftInside(ship, from = null) {
      if (!rift.visible || riftOpen(rift.userData.age) < 0.9) return false;
      return riftCrossed(from && [from.x, from.y, from.z], [ship.x, ship.y, ship.z], rift.position.toArray(riftHere), RIFT.r * 0.8);
    },
    // how it draws a ship near it in dt, as it opens (null with none open)
    riftDrift(ship, dt) {
      if (!rift.visible || rift.userData.age < 0) return null;
      return riftDrift(ship, rift.position.toArray(riftHere), RIFT.r, riftOpen(rift.userData.age), dt);
    },
    // close it now (the ship's been through)
    closeRift() {
      if (rift.visible) rift.userData.age = Math.max(rift.userData.age, RIFT.life - RIFT_TIME.close);
    },
    // the rift as riftFeed.js reads it, while it's there: where, how big, how open, and which (its seed); else null
    get riftNow() {
      if (!rift.visible || rift.userData.age < 0) return null;
      return { at: rift.position.toArray(), r: RIFT.r, open: riftOpen(rift.userData.age), seed: rift.userData.seed };
    },
    // a flare across its mouth (0 … 1): something swallowed
    riftGulp(k) {
      if (rift.visible) rift.userData.gulp = Math.min(1, Math.max(rift.userData.gulp ?? 0, k));
    },

    // a comet across the sky, well away from you, crossing your view
    comet(ship) {
      const [fx, fz] = forward(ship.heading);
      const side = Math.random() < 0.5 ? -1 : 1;
      const ahead = 120 + Math.random() * 60;
      flight.from.set(ship.x + fx * ahead + fz * side * 40, ship.y + 4 + Math.random() * 8, ship.z + fz * ahead - fx * side * 40);
      flight.vel.set(-fz * side, -0.1, fx * side).normalize().multiplyScalar(9 + Math.random() * 4);
      flight.age = 0;
      flight.life = 28;
      if (!rock.asked) {
        rock.asked = true;
        upgrade(nucleus, 'comet', { tier, free: true }).then((ok) => (rock.real = ok));
      }
      comet.visible = true;
    },

    // ship: yours ({ x, y, z, heading, speed }), for the capital ship's guns, or null
    update(dt, t, camera, ship = null) {
      let busy = false;
      camera.getWorldPosition(cam);
      parent.worldToLocal(cam);

      // the capital ship: the rules move it (and fight it); this poses it
      clock += dt;
      // (its model came while its stand-in was here: drawn as itself from now, its parts seated on it)
      if (sd && !sd.model && cap.state === 'here' && fleet.loaded(sdKind)) {
        unbuild();
        build(cap.kind);
        sd.group.visible = true;
        cap.refit({ top: sdTop });
      }
      const was = cap.state;
      if (cap.state && cap.update(dt, ship)) busy = true;
      for (const e of cap.events.splice(0)) {
        capEvents.push(e);
        if (e.type === 'leaving') {
          sdFlash.visible = true;
          sdFlash.position.set(...cap.at);
        } else if (e.type === 'blast') {
          const m = blasts.find((o) => !o.visible) ?? blasts[0];
          m.position.set(...e.at);
          m.userData.age = 0;
          m.userData.size = e.size;
          m.visible = true;
        } else if (e.type === 'dead') {
          endFlash = 0;
          sdFlash.visible = true;
          sdFlash.position.set(...cap.at);
        }
      }
      if (was && !cap.state && sd) {
        sd.group.visible = false;
        scars?.clear(sd.group);
      }
      scars?.update(dt);
      if (cap.state && sd) {
        const g = sd.group;
        g.position.set(...cap.at);
        g.rotation.set(cap.pitch, cap.heading + Math.PI, cap.roll); // (its nose is +z; forward() is −z at heading 0)
        // smeared along its line of flight while it comes out of hyperspace (or goes in)
        const { stretch, shift } = jumpSmear(cap.state, cap.age / JUMP, cap.len);
        g.scale.set(cap.len, cap.len, cap.len * stretch);
        g.translateZ(shift);
        sd.update(t);
        // (hard on as it comes and harder as it goes, ticking over while it holds, out as it dies)
        engines?.set(sd.engine, { throttle: cap.state === 'here' ? 0.35 : cap.state === 'dying' ? 0 : 1, boost: cap.state === 'out' ? 1 : 0 });
      }
      if (sdFlash.visible) {
        const a = endFlash >= 0 ? endFlash : cap.state === 'in' || cap.state === 'out' ? cap.age : JUMP + 1;
        const k = a < 0.15 ? a / 0.15 : Math.exp(-(a - 0.15) * (endFlash >= 0 ? 2 : 4));
        // (a flash through a lens, glowMaps' flare: a hard heart, a streak and rays, its quad
        // far bigger than what it lights)
        sdFlash.scale.setScalar(cap.len * (1 + 1.6 * k) * (endFlash >= 0 ? 2.4 : 1));
        sdFlash.material.opacity = k;
        if (a > 1.2 && endFlash < 0) sdFlash.visible = false;
        if (endFlash >= 0) {
          endFlash += dt;
          if (endFlash > 2.4) {
            endFlash = -1;
            sdFlash.visible = false;
          }
        }
      }
      // its parts, bracketed while they can be hit; the bridge once the shields are gone
      const targets = cap.targets;
      marks.forEach((m, i) => {
        const tg = targets[i];
        m.visible = Boolean(tg);
        if (!tg) return;
        busy = true;
        m.material = markMats[tg.id === 'cap:bridge' ? 'bridge' : 'shield'];
        // (the bracket frames the part on the hull: a thin frame, drawn over the ship as the HUD's own marker is; a
        // little inside the zone a shot there takes it in, capitalRules.js's ZONE, so a Star Destroyer's two domes
        // are two frames and not one tangle of corners)
        m.position.set(tg.at.x, tg.at.y, tg.at.z);
        m.scale.setScalar((tg.size / 1.4) * BRACKET * (1 + 0.04 * Math.sin(t * 4 + i)));
        m.material.opacity = 0.7 + 0.25 * Math.sin(t * 4 + i);
      });
      // a part that's been hurt sparks; one that's gone burns where it stood
      fires.forEach((m, i) => {
        const p = cap.state === 'here' || cap.state === 'dying' ? cap.parts[i] : null;
        const hurt = p ? 1 - p.hp / p.hpMax : 0;
        m.visible = hurt > 0;
        if (!m.visible) return;
        busy = true;
        const flick = 0.75 + 0.25 * Math.sin(t * 23 + i * 2.1) * Math.sin(t * 7.3 + i);
        m.position.set(p.at[0], p.at[1], p.at[2]);
        if (p.alive) {
          // (sparking: on and off, more of it the nearer it is to going)
          m.visible = Math.sin(t * (9 + i * 2) + i * 1.7) > 0.6 - hurt * 1.1;
          m.scale.setScalar(p.r * cap.len * (0.35 + 0.6 * hurt) * flick);
          m.material.opacity = 0.9;
        } else {
          m.scale.setScalar(p.r * cap.len * 1.2 * flick);
          m.material.opacity = 0.8;
        }
      });
      // its turbolasers' bolts
      boltMeshes.forEach((m, i) => {
        const b = cap.bolts[i];
        m.visible = Boolean(b);
        if (!b) return;
        m.material = boltMats[cap.kind] ?? boltMats.destroyer;
        m.position.set(b.x, b.y, b.z);
        m.lookAt(parent.localToWorld(tmp.set(b.x + b.vx, b.y + b.vy, b.z + b.vz)));
      });
      // the blasts along it as it goes
      for (const m of blasts) {
        if (!m.visible) continue;
        busy = true;
        m.userData.age += dt;
        const a = m.userData.age;
        const k = a < 0.1 ? a / 0.1 : Math.max(0, 1 - (a - 0.1) / 0.7);
        m.scale.setScalar(m.userData.size * (1 + a * 3));
        m.material.opacity = k;
        if (a > 0.8) m.visible = false;
      }

      if (hover.state) {
        busy = true;
        hover.age += dt;
        if (hover.state === 'here' && hover.age > CHOPPER.stay) {
          hover.state = 'out';
          hover.age = 0;
        }
        const g = chopper.group;
        // hanging there, a little unsteady; then up and away, nose down, gone
        const up = hover.state === 'out' ? hover.age * hover.age * 1.6 : 0;
        g.position.set(hover.at.x + Math.sin(t * 0.7) * 0.25, hover.at.y + Math.sin(t * 1.3) * 0.12 + up, hover.at.z + Math.cos(t * 0.6) * 0.25);
        g.rotation.set(hover.state === 'out' ? Math.min(0.4, hover.age * 0.2) : 0.12, hover.heading + Math.PI + Math.sin(t * 0.4) * 0.08, Math.sin(t * 0.9) * 0.05);
        g.scale.setScalar(CHOPPER.len);
        chopper.update(t);
        if (hover.state === 'out' && hover.age > CHOPPER.climb) {
          hover.state = null;
          g.visible = false;
        }
      }

      for (const m of portals) {
        if (!m.visible) continue;
        busy = true;
        m.userData.age += dt;
        const a = m.userData.age;
        const open = a < 0.5 ? a / 0.5 : a < 1.6 ? 1 : Math.max(0, 1 - (a - 1.6) / 0.5);
        m.material.uniforms.uOpen.value = open;
        m.material.uniforms.uT.value = t;
        m.scale.setScalar(1.3 * (0.3 + 0.7 * open));
        face(m, camera);
        if (a > 2.1) m.visible = false;
      }

      if (ejection.update(dt, t, camera)) busy = true;

      if (rift.visible) {
        busy = true;
        rift.userData.age += dt;
        const age = rift.userData.age;
        const phase = riftPhase(age, RIFT.life);
        const u = riftMat.uniforms;
        u.uSeam.value = phase.seam;
        u.uWidth.value = phase.width;
        u.uFlash.value = Math.min(1, phase.flash + (rift.userData.gulp ?? 0) * RIFT_GULP.flash);
        rift.userData.gulp = Math.max(0, (rift.userData.gulp ?? 0) - dt * RIFT_GULP.fade);
        u.uSeed.value = rift.userData.seed ?? 0.5;
        u.uT.value = t;
        rift.scale.setScalar(RIFT.r * 2);
        face(rift, camera);
        if (age > RIFT.life) {
          rift.visible = false;
          rift.userData.age = -1;
        }
      }

      if (comet.visible) {
        busy = true;
        flight.age += dt;
        const k = flight.age / flight.life;
        const fade = Math.min(1, flight.age / 3, (flight.life - flight.age) / 3);
        tmp.copy(flight.from).addScaledVector(flight.vel, flight.age);
        head.position.copy(tmp);
        coma.position.copy(tmp);
        head.scale.setScalar(2.2);
        coma.scale.setScalar(9);
        head.material.opacity = fade;
        coma.material.opacity = fade * 0.8;
        nucleus.visible = rock.real;
        if (rock.real) {
          nucleus.position.copy(tmp);
          nucleus.scale.setScalar(Math.max(1e-3, fade));
          nucleus.rotation.x += dt * 0.07;
          nucleus.rotation.y += dt * 0.2;
        }
        // the tails stream away from the sun (the origin); the dust tail lags,
        // curving back along the comet's path
        const away = tmp.clone().normalize();
        const back = flight.vel.clone().normalize().negate();
        for (const [mesh, bend] of [
          [ion, 0],
          [dust, 0.35],
        ]) {
          const u = mesh.material.uniforms;
          u.uHead.value.copy(tmp);
          u.uDir.value.copy(away);
          u.uBend.value.copy(back).multiplyScalar(bend);
          u.uCam.value.copy(cam);
          u.uFade.value = fade;
        }
        if (k >= 1) comet.visible = false;
      }
      return busy;
    },

    dispose() {
      engines?.remove(sd?.engine);
      sd?.dispose();
      chopper?.dispose();
      ejection.dispose();
      for (const x of made) x.dispose();
      nucleus.userData.propGone = true; // (a model still coming isn't put on it)
      nucleus.geometry.dispose();
      nucleus.material.dispose();
    },
  };
}
