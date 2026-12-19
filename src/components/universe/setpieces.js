// The director's set pieces (director.js says when): the big moments that
// aren't just traffic.
//
// - A capital ship drops out of hyperspace near you: it comes in long
//   and thin, smeared along its line of flight in a flash of blue-white
//   (its nose running in from behind to where it stops: capitalRules.js's
//   jumpSmear), and snaps to its own shape, then drifts on, its fighters
//   launching from its belly; a while later it jumps away again, the nose
//   streaking off ahead and the stern after it. Which ship is the crew's
//   side's (sides.js's `capitalShip`): a Star Destroyer, a Federation
//   cruiser, a Madrigal freighter. It's a fight, too (capitalRules.js, the
//   rules; this draws them): its shield parts are bracketed on it, blue-white,
//   and the bridge amber once they're gone; its turbolasers' fat bolts fly
//   at you; and with its bridge gone it lists and goes up along its length.
//   What you do to it shows on it: a shot that meets its hull leaves the
//   plating hot where it landed (lib/three/fx/hullScars.js; a ripple off
//   its shield while that stands), a part you've hurt sparks, and one you've
//   put out burns where it stood, all riding with the ship. It comes in as
//   itself: a kind whose model is on its way waits for it, and for the hit
//   shapes made of it (`destroyer` declines till then, and the director
//   tries again later; after CAPITAL_WAIT seconds the stand-in built in code
//   comes instead), and a model that lands while the stand-in is here takes
//   its place there and then, its parts seated on it again
//   (capitalRules.js's `refit`): what you shoot is what you see.
// - A DEA helicopter for the roadblock (Albuquerque's): it drops in ahead of
//   you and hangs there, nose on, its searchlight on you, while the SUVs
//   hold you; when they're seen off (or after a while) it climbs away.
// - Portals: green portals swirl open where the Council of Ricks comes
//   through (as many as there are of them), and close behind them: Rick’s
//   portal, the one Houdini fluid on its funnel with the drops it throws
//   (lib/three/portal/face.js), each door at its own moment in the loop.
// - A comet: a bright head in a glowing coma, a straight blue ion tail and a
//   broader, curving dust tail, both streaming away from the sun, crossing
//   the sky well away from you; or, handed a pass (events/sweeps.js's
//   cometPass), on that, close. From mid up a dark rock tumbles in its head
//   (Meshy's comet, meshyProps.js, asked for at the first comet).
// - A solar flare: the nearest star swells and blazes over a few seconds,
//   loops of plasma rising off it, then a coronal mass ejection, a cone of
//   glowing filaments, runs out from it at you (cme.js), and through you (the
//   scene takes the shields and scrambles the HUD as it passes: `arrives`).
// - A rift: a tear in space ahead of you and off to one side (riftLook.js):
//   a seam of light runs out, splits with a flash and yawns open on
//   somewhere else, holds for a while, and seals again (riftRules.js's
//   riftPhase). Near it, it draws you in, gently; fly into it (or through
//   it between two frames) and the scene takes you out of it somewhere else
//   on the map. The one mesh is a wormhole's too (events/playSignals.js):
//   asked, it holds open longer and larger, where it's told.
//
// createSetPieces(parent, { small, fleet, solids, engines }) → { destroyer(ship, kind) → { hangar } | null, warm(kind), leave(), cleared(),
//   destroyerHere, targets, solids (its hull: capitalRules.js's), hit(from, to, punch) → hit | null, drain() → events (capitalRules.js's),
//   roadblock(ship, lead) → boolean, chopperHere,
//   portals(points), comet(ship, { pass }) → { going, end() } (pass: { from, vel, life }, else today's crossing;
//     going while it's this one flying, end() hides it if it is), flare(star, ship) → { arrives } | null,
//   rift(ship, { solids, life, r, at }) → boolean (solids: what it keeps clear of, the
//     `solids` thunk's unless given; life and r: how long it holds and its size, today's
//     unless given; at: where, else riftSpot's, clear by its size), riftAt, riftInside(ship, from) (from: where
//     the ship was a frame ago, or null), riftDrift(ship, dt) → [dx, dy, dz] | null (its pull), closeRift(),
//   riftNow → { at, r, open, seed } | null (riftFeed.js's), riftGulp(k) (a flare across its mouth, k 0 … 1:
//     something swallowed),
//   update(dt, t, camera, ship) → busy, dispose() }
// Everything is in `parent`'s space (the map's).

import * as THREE from 'three';
import { device } from '../../lib/device';
import { createFleet } from './glbFleet';
import { upgrade } from './meshyProps';
import { flareMap, glowMap } from '../../lib/three/glowMaps';
import { boltGeometry, boltMaterials } from '../../lib/three/bolts';
import { SOLIDS, forward } from './ship';
import { RIFT_R, riftSpot } from './nav';
import { RIFT_FRAG, RIFT_QUAD, riftUniforms } from './riftLook';
import { RIFT_GULP, RIFT_TIME, riftCrossed, riftDrift, riftPhase } from './riftRules';
import { createPortalFace } from '../../lib/three/portal/face';
import { createEjection } from './cme';
import { JUMP, LENGTH, arrival, arrivalSpot, createCapital, jumpSmear } from './capitalRules';
import { bracketTexture, createHullScars, scarTexture } from '../../lib/three/fx/hullScars';
import { pieceCapitalPose } from '../../lib/combat/pose';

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
const CHOPPER = { len: 1.6, ahead: 22, above: 0.4, stay: 45, climb: 6, arrive: 1.5, fadeOut: 1.5 }; // map units long; where it hangs; seconds it stays, arrives, climbs and fades
const smooth = (x) => {
  const k = Math.max(0, Math.min(1, x));
  return k * k * (3 - 2 * k);
};
const FLARE_RISE = 3; // seconds the star swells before the shell leaves it
const FLARE_SPEED = 150; // map units a second the shell runs out at
const RIFT = { r: RIFT_R, life: 20 }; // its radius (nav.js picks where it opens) and how long it holds (riftRules.js times its opening and closing)

// a Council portal: its lip, in its mesh’s units, where the flat card it was
// once drawn on had it (half the card, which reached 1.22 lip radii out), and
// the first door’s seed, each next door’s a step on (setpiecesNodes.js’s the same)
const COUNCIL_PORTAL = { lip: 0.5 / 1.22, seed: 7 };
const UV_VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

// the comet's tails: a long strip that turns to face the camera about its
// own length, bright at the head, fading and widening along it, the edges
// soft. aAlong: 0 at the head, 1 at the tail's end; aSide: −1…1 across
const TAIL_VERT = `
attribute float aAlong;
attribute float aSide;
uniform vec3 uHead;
uniform vec3 uDir;
uniform vec3 uBend;
uniform vec3 uCam;
uniform float uLength;
uniform float uWidth;
varying float vAlong;
varying float vSide;
void main() {
  vAlong = aAlong;
  vSide = aSide;
  // along the tail (the dust tail curves off to one side as it goes)
  vec3 p = uHead + uDir * aAlong * uLength + uBend * aAlong * aAlong * uLength;
  vec3 toCam = uCam - p;
  vec3 across = cross(uDir, toCam);
  float l = length(across);
  across = l > 1e-5 ? across / l : vec3(0.0, 1.0, 0.0);
  p += across * aSide * uWidth * (0.15 + 0.85 * sqrt(clamp(aAlong, 0.0, 1.0)));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const TAIL_FRAG = `
uniform vec3 uColor;
uniform float uFade;
varying float vAlong;
varying float vSide;
void main() {
  float across = clamp(1.0 - abs(vSide), 0.0, 1.0);
  float along = clamp(1.0 - vAlong, 0.0, 1.0);
  gl_FragColor = vec4(uColor * across * across * along * along * uFade, 1.0);
}`;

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
  const mat = new THREE.ShaderMaterial({
    vertexShader: TAIL_VERT,
    fragmentShader: TAIL_FRAG,
    uniforms: {
      uHead: { value: new THREE.Vector3() },
      uDir: { value: new THREE.Vector3(1, 0, 0) },
      uBend: { value: new THREE.Vector3() },
      uCam: { value: new THREE.Vector3() },
      uLength: { value: length },
      uWidth: { value: width },
      uColor: { value: new THREE.Color(...color) },
      uFade: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  return mesh;
}

// solids: what's solid where this flies (the map's, as it comes; a star
// system's, in the galaxy), so a capital ship never drops in inside a planet
// hulls: galaxy/hulls.js's (the galaxy's hulls design): with it a shot meets the
// capital on the game's shapes, and `shapes` is its hull and pose for the
// ship to be kept out of (galaxy/scene.js); without, its chain of spheres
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
  const hover = { state: null, age: 0, at: new THREE.Vector3(), heading: 0, pitch: 0, pitchFrom: 0 };
  let sdFlashDue = false;
  const sdFlash = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: flare, color: new THREE.Color(2.4, 3.2, 5), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })));
  sdFlash.visible = false;
  parent.add(sdFlash);
  // its parts, marked (blue-white for the shields, amber for the bridge), its bolts, and the blasts as it goes
  const markMats = { shield: keep(new THREE.SpriteMaterial({ map: glow, color: new THREE.Color(0.55, 1.0, 2.1), blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true })), bridge: keep(new THREE.SpriteMaterial({ map: glow, color: new THREE.Color(2.1, 0.95, 0.3), blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true })) };
  const marks = Array.from({ length: 3 }, () => {
    const m = new THREE.Sprite(markMats.shield);
    m.visible = false;
    parent.add(m);
    return m;
  });
  // a part hurt (sparking) or put out (burning where it stood), one a part
  const fires = Array.from({ length: 3 }, () => {
    const m = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: glow, color: new THREE.Color(2.6, 1.0, 0.25), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })));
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
  const boltMats = Object.fromEntries(Object.entries(BOLT_COLOR).map(([k, c]) => [k, boltMaterials(new THREE.Color(...c)).map(keep)]));
  const boltMeshes = Array.from({ length: 12 }, () => {
    const m = new THREE.Mesh(boltGeo, boltMats.destroyer);
    m.visible = false;
    m.frustumCulled = false;
    parent.add(m);
    return m;
  });
  const blastMat = keep(new THREE.SpriteMaterial({ map: glow, color: new THREE.Color(5, 2.6, 1.2), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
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

  // portals, a few at once: each Rick’s, its fluid’s own light put through the
  // output transform here as the card’s was (light: false)
  const portals = Array.from({ length: 4 }, (_, i) => {
    const p = keep(createPortalFace({ lip: COUNCIL_PORTAL.lip, seed: COUNCIL_PORTAL.seed + i, light: false }));
    p.mesh.name = 'council-portal';
    p.mesh.visible = false;
    p.mesh.userData.age = 0;
    parent.add(p.mesh);
    return p;
  });

  // the comet
  const comet = new THREE.Group();
  const head = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: glow, color: new THREE.Color(4, 4.2, 4.6), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })));
  const coma = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: glow, color: new THREE.Color(0.5, 0.9, 1.2), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })));
  const ion = tail([0.45, 0.85, 2.2], 1.6, small ? 70 : 90);
  const dust = tail([1.6, 1.25, 0.8], 4.2, small ? 50 : 65);
  for (const t of [ion, dust]) made.push(t.geometry, t.material);
  comet.add(ion, dust, coma, head);
  // (its nucleus, a dark rock tumbling in its glow: Meshy's comet, from mid up once it comes, asked for at
  // the first comet; none on low, the glow alone as it was)
  const nucleus = new THREE.Mesh(new THREE.IcosahedronGeometry(0.6, 1), new THREE.MeshStandardMaterial({ color: '#4a4640', roughness: 0.95 }));
  nucleus.visible = false;
  comet.add(nucleus);
  const rock = { asked: false, real: false };
  comet.visible = false;
  parent.add(comet);
  const flight = { age: 0, life: 0, from: new THREE.Vector3(), vel: new THREE.Vector3(), n: 0 };

  // the flare: the star's glare, its prominences and the ejection running
  // out from it (cme.js)
  const ejection = createEjection(parent, { small, glow });

  // the rift (riftLook.js), on a quad wider than it is for its haze
  const riftMat = keep(new THREE.ShaderMaterial({ vertexShader: UV_VERT, fragmentShader: RIFT_FRAG, uniforms: riftUniforms(), transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide }));
  const rift = new THREE.Mesh(keep(new THREE.PlaneGeometry(RIFT_QUAD, RIFT_QUAD)), riftMat);
  rift.visible = false;
  rift.userData = { age: -1, life: RIFT.life, r: RIFT.r, seed: 0.5 }; // (this one's: today's, or a wormhole's)
  parent.add(rift);
  const riftOpen = (age) => riftPhase(age, rift.userData.life).open;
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
      sd.group.visible = false;
      sdFlash.visible = false;
      sdFlash.position.set(...cap.at);
      sdFlashDue = true;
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
      if (hover.state === 'here' || hover.state === 'in') {
        hover.pitchFrom = hover.pitch;
        hover.state = 'out';
        hover.age = 0;
      }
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
      hover.state = 'in';
      hover.age = 0;
      hover.pitch = 0;
      hover.pitchFrom = 0;
      chopper.group.visible = false;
      return true;
    },
    get chopperHere() {
      return hover.state === 'here' || hover.state === 'in';
    },
    // where the comet's head is, for checking from a browser
    get cometAt() {
      return comet.visible ? head.position.clone() : null;
    },
    get destroyerHere() {
      return cap.here;
    },
    // its hull as the game's shapes, where it's drawn, while it's here to hit:
    // { id (its first solid's, for a crash), hull, pose, reach } or null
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
        const m = portals[i].mesh;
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
    // there's room for it clear of anything solid (what `solids` gives, grown
    // by how much larger than today's it is); false if not (or if one's
    // already open). Asked, it holds `life`, `r` across, at `at`
    rift(ship, { solids: round = solids(), life = RIFT.life, r = RIFT.r, at = null } = {}) {
      if (rift.userData.age >= 0) return false;
      const spot = at ?? riftSpot(ship, Math.random, r > RIFT.r ? round.map((o) => ({ ...o, r: o.r + r - RIFT.r })) : round);
      if (!spot) return false;
      rift.position.set(...spot);
      rift.userData = { age: 0, life, r, seed: Math.random() };
      rift.scale.setScalar(r * 2);
      rift.visible = true;
      return true;
    },
    // where the rift is while it's open, or null
    get riftAt() {
      return rift.visible && rift.userData.age >= 0 ? rift.position : null;
    },
    // the ship's in it (it's open enough, and the ship's inside its ring, or its way this frame from `from`
    // went through it: a fast ship passes the mouth between two frames)
    riftInside(ship, from = null) {
      if (!rift.visible || riftOpen(rift.userData.age) < 0.9) return false;
      return riftCrossed(from && [from.x, from.y, from.z], [ship.x, ship.y, ship.z], rift.position.toArray(riftHere), rift.userData.r * 0.8);
    },
    // how it draws a ship near it in dt, as it opens (null with none open)
    riftDrift(ship, dt) {
      if (!rift.visible || rift.userData.age < 0) return null;
      return riftDrift(ship, rift.position.toArray(riftHere), rift.userData.r, riftOpen(rift.userData.age), dt);
    },
    // close it now (the ship's been through)
    closeRift() {
      if (rift.visible) rift.userData.age = Math.max(rift.userData.age, rift.userData.life - RIFT_TIME.close);
    },
    // the rift as riftFeed.js reads it, while it's there: where, how big, how open, and which (its seed); else null
    get riftNow() {
      if (!rift.visible || rift.userData.age < 0) return null;
      return { at: rift.position.toArray(), r: rift.userData.r, open: riftOpen(rift.userData.age), seed: rift.userData.seed };
    },
    // a flare across its mouth (0 … 1): something swallowed
    riftGulp(k) {
      if (rift.visible) rift.userData.gulp = Math.min(1, Math.max(rift.userData.gulp ?? 0, k));
    },

    // a comet across the sky, well away from you, crossing your view; or on
    // the pass it's handed. Its own while it's this one flying
    comet(ship, { pass = null } = {}) {
      if (pass) {
        flight.from.set(...pass.from);
        flight.vel.set(...pass.vel);
      } else {
        const [fx, fz] = forward(ship.heading);
        const side = Math.random() < 0.5 ? -1 : 1;
        const ahead = 120 + Math.random() * 60;
        flight.from.set(ship.x + fx * ahead + fz * side * 40, ship.y + 4 + Math.random() * 8, ship.z + fz * ahead - fx * side * 40);
        flight.vel.set(-fz * side, -0.1, fx * side).normalize().multiplyScalar(9 + Math.random() * 4);
      }
      flight.age = 0;
      flight.life = pass?.life ?? 28;
      if (!rock.asked) {
        rock.asked = true;
        upgrade(nucleus, 'comet', { tier, free: true }).then((ok) => (rock.real = ok));
      }
      comet.visible = true;
      const n = (flight.n += 1);
      const mine = () => comet.visible && flight.n === n;
      return {
        get going() {
          return mine();
        },
        end() {
          if (mine()) comet.visible = false;
        },
      };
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
        g.visible = true;
        if (sdFlashDue) {
          sdFlashDue = false;
          sdFlash.visible = true;
          sdFlash.position.set(...cap.at);
        }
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
        if (hover.state === 'in' && hover.age >= CHOPPER.arrive) {
          hover.state = 'here';
          hover.age = 0;
        } else if (hover.state === 'here' && hover.age > CHOPPER.stay) {
          hover.pitchFrom = hover.pitch;
          hover.state = 'out';
          hover.age = 0;
        }
        const g = chopper.group;
        // ease down in, hang there unsteady, then pitch smoothly and climb away fading out
        let dy = 0;
        let scaleK = 1;
        if (hover.state === 'in') {
          const k = smooth(hover.age / CHOPPER.arrive);
          dy = 14 * (1 - k);
          scaleK = k;
          hover.pitch = 0.12 * k;
        } else if (hover.state === 'out') {
          dy = hover.age * hover.age * 1.6;
          scaleK = 1 - smooth((hover.age - (CHOPPER.climb - CHOPPER.fadeOut)) / CHOPPER.fadeOut);
          hover.pitch = hover.pitchFrom + (0.4 - hover.pitchFrom) * smooth(hover.age / 1.4);
        } else {
          hover.pitch = 0.12;
        }
        g.position.set(hover.at.x + Math.sin(t * 0.7) * 0.25, hover.at.y + Math.sin(t * 1.3) * 0.12 + dy, hover.at.z + Math.cos(t * 0.6) * 0.25);
        g.rotation.set(hover.pitch, hover.heading + Math.PI + Math.sin(t * 0.4) * 0.08, Math.sin(t * 0.9) * 0.05);
        g.scale.setScalar(CHOPPER.len * Math.max(0.001, scaleK));
        g.visible = true;
        chopper.update(t);
        if (hover.state === 'out' && hover.age >= CHOPPER.climb) {
          hover.state = null;
          g.visible = false;
        }
      }

      for (const p of portals) {
        const m = p.mesh;
        if (!m.visible) continue;
        busy = true;
        m.userData.age += dt;
        const a = m.userData.age;
        const open = a < 0.5 ? a / 0.5 : a < 1.6 ? 1 : Math.max(0, 1 - (a - 1.6) / 0.5);
        // (grown from a point and wound up as it opens, the card’s way; its drops thrown with it)
        p.update(t, open);
        m.scale.setScalar(1.3 * (0.3 + 0.7 * open));
        face(m, camera);
        if (a > 2.1) m.visible = false;
      }

      if (ejection.update(dt, t, camera)) busy = true;

      if (rift.visible) {
        busy = true;
        rift.userData.age += dt;
        const age = rift.userData.age;
        const phase = riftPhase(age, rift.userData.life);
        const u = riftMat.uniforms;
        u.uSeam.value = phase.seam;
        u.uWidth.value = phase.width;
        u.uFlash.value = Math.min(1, phase.flash + (rift.userData.gulp ?? 0) * RIFT_GULP.flash);
        rift.userData.gulp = Math.max(0, (rift.userData.gulp ?? 0) - dt * RIFT_GULP.fade);
        u.uSeed.value = rift.userData.seed ?? 0.5;
        u.uT.value = t;
        rift.scale.setScalar(rift.userData.r * 2);
        face(rift, camera);
        if (age > rift.userData.life) {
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
