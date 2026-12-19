// The Space Cruiser and its crew, all of ./cruiser3d.js but its paint and
// its canvas: the saucer's measurements, the crew sat and fitted under the
// glass, their life in their seats, with the cast, the ink, the glass and
// the wardrobe's colours passed in (buildCruiserWith), so ./cruiser3d.js
// builds it in GLSL and ./cruiser3dNodes.js in nodes. What follows is
// cruiser3d.js's own account.
//
// The Space Cruiser in 3D for the flight down the Rick and Morty page
// (./CruiserFlight.jsx): the detailed cruiser with Rick at
// the wheel and Morty beside him, both sat in their seats (Meshy's seated
// clip) under the glass dome on a small see-through canvas that the page moves
// about. Here it only turns: pose() points the nose the way it's flying
// (swinging round through facing you as it swoops from one side to the
// other), dips it as it drops, banks it and rolls it into a portal. The
// crew sit on their animators (base 'sit'): Rick takes a pull on his flask
// now and then over the wheel, and Morty throws his hands up when it dives.
// Loaded only where 3D is on; null if anything won't start.

import * as THREE from 'three';
import { local } from '../../lib/hooks';
import { LOOK_KEY, readLooks } from './wardrobe/looks';
import { bodyAsset, bodyKind, withWardrobe } from './wardrobe/wearBodies';
import { sharpen } from '../../lib/three/textures';
import { glowMap } from '../../lib/three/glowMaps';
import { grain } from '../../lib/three/grain';
import { seeded } from '../../lib/seeded';
import { domeOf, fitScale } from './seatFit';
import { crewLean } from './crewLean';
import { makeCanvas } from '../../lib/canvas';

const INK = 0x1b1424;
// (the saucer's measurements are shared with the C-137 world, which draws it bigger: scale them by its height over TALL)
export const TALL = 1.7; // the saucer's height, in the scene's units (it's 3.54 across)
export const SPAN = 2.4; // half the canvas's width, in the same units
export const GLASS = 0.4775; // the share of the saucer's height where the hull stops and the dome starts
// how tall Rick and Morty would stand, and where they sit: across (Rick on
// the right as you look at the nose, as in the show; their heads over it),
// forward, the height of their feet, sat, and of their hips on the seats
// (the saucer's units, nose +z)
export const CREW = { rick: [1.86, 0.34], morty: [1.48, -0.34], z: -0.044, y: 0.112, hips: 0.62 };
// how far inside the glass every bit of them stays, sat (the saucer's units):
// the width of their ink, and room for Rick's flask and Morty's fright
const SEAT_ROOM = 0.05;
// the backs of the two exhaust cans
export const CANS = [[1.486, 0.854, -0.692], [-1.486, 0.854, -0.692]];
// Rick's flask, every so often (s); a dive steep enough to frighten Morty
// (how far down the nose is, 0…1), and not again for a while (s)
const FLASK = [14, 34];
const DIVE = { on: 0.6, off: 0.35, rest: 3 };

// The crew's own life, sat in their seats: each frame, `crew` stepped on
// its animator; Rick's flask on his upper half between FLASK's seconds;
// Morty's fright on his when a dive starts (dive: 0…1). Returns the next
// state ({ flaskIn, diving, scaredAt }).
export function crewLife({ rick, morty }, st, t, dt, dive = 0, rand = Math.random) {
  const next = { ...st };
  if (rick?.play) {
    next.flaskIn = (st.flaskIn ?? FLASK[0] * rand()) - dt;
    if (next.flaskIn <= 0) {
      rick.play('drink', { layer: 'upper' });
      next.flaskIn = FLASK[0] + (FLASK[1] - FLASK[0]) * rand();
    }
  }
  if (dive >= DIVE.on && !st.diving) {
    next.diving = true;
    if (morty?.play && t - (st.scaredAt ?? -Infinity) >= DIVE.rest) {
      morty.play('scared', { layer: 'upper' });
      next.scaredAt = t;
    }
  } else if (dive <= DIVE.off) next.diving = false;
  return next;
}

// The glass's points (above the rim, GLASS of the way up each mesh, as
// glassDome has it) in `frame`'s own space, for seatFit's dome.
function glassPoints(body, frame) {
  frame.updateMatrixWorld(true);
  const into = frame.matrixWorld.clone().invert();
  const m = new THREE.Matrix4();
  const v = new THREE.Vector3();
  const pts = [];
  const bubble = body.getObjectByName('Bubble');
  body.traverse((o) => {
    if (!o.isMesh || (bubble && o !== bubble)) return;
    o.geometry.computeBoundingBox();
    const { min, max } = o.geometry.boundingBox;
    const rim = bubble ? min.y : min.y + (max.y - min.y) * GLASS;
    m.multiplyMatrices(into, o.matrixWorld);
    const pos = o.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      if (v.y < rim) continue;
      v.applyMatrix4(m);
      pts.push(v.x, v.y, v.z);
    }
  });
  return pts;
}

// Every third point of a mesh as it's posed, into `into`'s frame, pushed
// onto `out` ([x, y, z, …]). A skinned mesh is skinned here as its shader
// does it, with each bone's matrix made once a pose (three's
// getVertexPosition makes them again for every point: too slow for
// thousands, eight poses over).
const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
function posedPoints(o, into, out, every = 3) {
  const pos = o.geometry.attributes.position;
  if (!o.isSkinnedMesh) {
    _m.multiplyMatrices(into, o.matrixWorld);
    for (let i = 0; i < pos.count; i += every) {
      _p.fromBufferAttribute(pos, i).applyMatrix4(_m);
      out.push(_p.x, _p.y, _p.z);
    }
    return;
  }
  o.skeleton.update();
  const { boneMatrices, bones } = o.skeleton;
  // into × the mesh × its bind inverse × each bone × its bind
  const lead = new THREE.Matrix4().multiplyMatrices(into, o.matrixWorld).multiply(o.bindMatrixInverse);
  const mats = bones.map((_, j) => new THREE.Matrix4().fromArray(boneMatrices, j * 16).premultiply(lead).multiply(o.bindMatrix).elements);
  const idx = o.geometry.attributes.skinIndex;
  const wt = o.geometry.attributes.skinWeight;
  for (let i = 0; i < pos.count; i += every) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    let [sx, sy, sz] = [0, 0, 0];
    for (let k = 0; k < 4; k++) {
      const w = wt.getComponent(i, k);
      if (w === 0) continue;
      const e = mats[idx.getComponent(i, k)];
      sx += w * (e[0] * x + e[4] * y + e[8] * z + e[12]);
      sy += w * (e[1] * x + e[5] * y + e[9] * z + e[13]);
      sz += w * (e[2] * x + e[6] * y + e[10] * z + e[14]);
    }
    out.push(sx, sy, sz);
  }
}

// A figure sat on his seat in `frame` (his group's parent, the hull): his
// hips on it (CREW.hips high, whatever his size: a figure placed by his
// feet sits as high as his legs are long) and his head over its `x` (a sat
// clip leans him off it). Returns how far he'd have to shrink about his
// hips for every bit of him (hair, hat, gear), all the way through his sat
// clip (SEAT_POSES of it: Morty hunches, a Councillor sits up), to stay
// SEAT_ROOM inside the dome (1: he fits as he is), and where he is:
// { fit, at (his hips), pos, scale }.
const SEAT_POSES = 8;
function sitUnder(c, x, dome, frame) {
  frame.updateMatrixWorld(true);
  const into = frame.matrixWorld.clone().invert();
  const where = (name) => c.group.getObjectByName(name)?.getWorldPosition(new THREE.Vector3()).applyMatrix4(into) ?? null;
  const hips = where('Hips');
  const head = where('Head');
  const pts = [];
  const pose = () => {
    frame.updateMatrixWorld(true);
    c.group.traverse((o) => {
      if (!o.isMesh || o.userData.ink) return;
      posedPoints(o, into, pts);
    });
  };
  // his sat clip at SEAT_POSES times through it, and back where it was
  const mixer = c.anim?.mixer ?? c.mixer;
  const sat = Object.values(c.anim?.actions ?? c.act ?? {}).find((a) => a.getEffectiveWeight() > 0.5);
  if (mixer && sat) {
    const was = sat.time;
    for (let i = 0; i < SEAT_POSES; i++) {
      sat.time = (i / SEAT_POSES) * sat.getClip().duration;
      mixer.update(0);
      pose();
    }
    sat.time = was;
    mixer.update(0);
  } else pose();
  let from = head?.x;
  if (from == null && pts.length) {
    let [x0, x1] = [Infinity, -Infinity];
    for (let i = 0; i < pts.length; i += 3) [x0, x1] = [Math.min(x0, pts[i]), Math.max(x1, pts[i])];
    from = (x0 + x1) / 2;
  }
  // The seated clip moves the hips back from the feet. Anchor all three axes
  // before fitting the hair to the glass so the torso clears the backrest.
  const move = new THREE.Vector3(from == null ? 0 : x - from, hips ? CREW.hips - hips.y : 0, hips ? CREW.z - hips.z : 0);
  c.group.position.add(move);
  for (let i = 0; i < pts.length; i += 3) {
    pts[i] += move.x;
    pts[i + 1] += move.y;
    pts[i + 2] += move.z;
  }
  const at = hips ? hips.add(move) : c.group.position.clone();
  const fit = pts.length ? fitScale(pts, at.toArray(), dome, { margin: SEAT_ROOM }) : 1;
  return { fit, at, pos: c.group.position.clone(), scale: c.group.scale.x };
}

// The cruiser drawn big and under a bloom (`fine`: the universe map's, the
// shipyard's), where this page's little canvas's look falls apart: a line
// 0.036 wide is a brush stroke there, and pokes through the hull at every
// seam and bolt; one step of shade a sixth down leaves a white saucer flat
// under a coloured sun; and the cans' glow, drawn soft and wide because
// nothing here blooms, is two green fog lamps over the hull. So: a line
// under half as wide, three steps of light (its shadow side takes the
// sky's colour, not the sun's), and the cans' mouths small and no brighter
// than the lit hull (the map's rule for every engine, universe/engines.js's
// ENGINE_CAP: the ship is the brightest thing in its own picture).
const FINE = { line: 0.015, glow: 0.52 };
const LINE = 0.036; // the hull's line, in the saucer's units (it's 3.54 across)
const PLASMA = new THREE.Color(0x68ff9a);
const PLASMA_EDGE = new THREE.Color(0x97ce4c);

// The cast shares its baked materials. Give the shell its own finish while
// retaining the albedo and the engraved relief where the asset has it.
export function finishCruiserExterior(body) {
  const changed = [];
  const maps = new Set();
  body?.traverse((o) => {
    const src = o.material;
    if (!o.isMesh || !src?.isMeshStandardMaterial) return;
    let finish;
    if (o.name === 'Bubble') {
      finish = new THREE.MeshPhysicalMaterial({
        name: src.name,
        color: 0xb8e2e9,
        metalness: 0,
        roughness: 0.11,
        ior: 1.47,
        clearcoat: 0.84,
        clearcoatRoughness: 0.08,
        transparent: true,
        opacity: 0.15,
        depthWrite: false,
        side: src.side,
      });
      o.userData.noPaint = true;
    } else if (o.name.startsWith('Hull_') && src.metalness >= 0.5 && o.geometry.hasAttribute('uv')) {
      finish = grain(src.clone(), 'metal', { repeat: [5, 12], strength: 0.34 });
      if (finish.normalMap !== src.normalMap) maps.add(finish.normalMap);
      if (finish.roughnessMap !== src.roughnessMap) maps.add(finish.roughnessMap);
    } else if (o.name === 'Pod_Drive_coil' || o.name === 'Pod_Arc_light') {
      finish = src.clone();
      finish.emissive.copy(o.name === 'Pod_Drive_coil' ? PLASMA : PLASMA_EDGE);
      finish.color.lerp(finish.emissive, 0.65);
    }
    if (!finish) return;
    o.material = finish;
    changed.push([o, src, finish]);
  });
  return () => {
    for (const [mesh, source, finish] of changed) {
      mesh.material = source;
      finish.dispose();
    }
    for (const map of maps) map.dispose();
    changed.length = 0;
    maps.clear();
  };
}

// a soft round glow, for the thruster
function glowTexture() {
  const c = makeCanvas(64, 64);
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255, 255, 255, 1)');
  g.addColorStop(0.3, 'rgba(255, 255, 255, 0.48)');
  g.addColorStop(1, 'rgba(255, 255, 255, 0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  sharpen(t);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// The cruiser itself, crew aboard: the saucer (its nose, the headlights,
// +z) TALL high and centred, Rick at the wheel and Morty beside him in their
// seated clips, the glass dome, the ink round everything and the exhaust
// cans' glow. Shared by the flight down this page and the universe map's
// cruiser. `ink` scales the outline's width, which is in the scene's units:
// a scene that draws the cruiser smaller passes its scale. update(t) breathes
// the crew and flickers the glow. Null if the saucer won't load.
// `crewInk`: the width of Rick and Morty's own line, in the saucer's units:
// as thick as this page's little canvas wants, and thinner where the
// cruiser's drawn big (the universe map's), or it's wider than a finger or
// the tip of a spike of Rick's hair and inks them over.
// `fine`: drawn big and under a bloom (FINE, above), not on this page's
// little canvas.
// `looks`: the wardrobe's (wardrobe/looks.js), as kept if none are given:
// Rick and Morty in their seats as you've dressed them.
// (`paint`: { createMeshyCast, inkHull, glassDome, dress }, ./cruiser3d.js's
// GLSL or ./cruiser3dNodes.js's nodes)
export const buildCruiserWith = (paint) => (opts) => buildCruiser(opts, paint);

// The cast the universe map's cruisers are made from (buildCruiser's
// `keep`), one for each paint (GLSL's, nodes'), kept for the page's life:
// the saucer and the crew fetched and parsed once, and every cruiser after
// (after a change of ship and back, or a second visit) only copies of them,
// on the one renderer that lasts the page. What a cruiser alone owns goes
// with it; what it shares with the cast stays (scene.js's ship's free); a
// model that didn't load is asked for again.
const casts = new Map(); // createMeshyCast → cast
const castFor = (createMeshyCast) => {
  if (!casts.has(createMeshyCast)) casts.set(createMeshyCast, createMeshyCast(withWardrobe()));
  return casts.get(createMeshyCast);
};

// `keep`: made from the kept cast (the universe map's, whose renderer lasts
// the page); without it, a cast of its own that goes with it (this page's
// own canvas, whose renderer is thrown away: one sharing the kept cast left
// its dead renderer held by the cast's things' dispose listeners for good)
async function buildCruiser({ ink = 1, crewInk = 0.026, looks = readLooks(local.get(LOOK_KEY)), keep = false, fine = false } = {}, { createMeshyCast, inkHull, glassDome, dress, fineLight = null }) {
  const cast = keep ? castFor(createMeshyCast) : createMeshyCast(withWardrobe());
  // the walk only to turn the seated clip to face ahead (see meshyCast)
  const have = new Set(['cruiser', 'rick', 'morty', bodyAsset(looks.rick), bodyAsset(looks.morty)]); // (the models loaded: a cast loads one again if asked)
  await cast.load(null, [...have], { clips: ['sit', 'walk'] });
  const body = cast.prop('cruiser', TALL);
  if (!body) {
    if (!keep) cast.dispose(); // (a kept one stays: the next cruiser asks for the saucer again)
    return null;
  }
  // the nose (its headlights) is +z; centred on the hull
  const hull = new THREE.Group();
  hull.position.y = -TALL / 2;
  hull.add(body);
  // the glass they sit under, in the hull's frame
  const dome = domeOf(glassPoints(body, hull));
  const detailed = !!body.getObjectByName('Bubble');
  // Rick at the wheel, Morty beside him, sat looking ahead, as the wardrobe
  // has them: each { c (the figure), look, fit (sitUnder's, once he's sat),
  // off (takes his look and ink off) }
  const seats = {};
  let seatedOn = true;
  let gone = false;
  // the two shrunk alike, as little as the one who'd come through the
  // glass needs, so Rick stays a head taller than Morty (each about his
  // hips); shown once both are sat
  const share = () => {
    const sat = Object.values(seats).filter(Boolean);
    const ready = sat.every((s) => s.fit);
    const k = Math.min(1, ...sat.filter((s) => s.fit).map((s) => s.fit.fit));
    for (const { c, fit } of sat) {
      if (fit) {
        c.group.scale.setScalar(fit.scale * k);
        c.group.position.copy(fit.pos).sub(fit.at).multiplyScalar(k).add(fit.at);
      }
      c.group.visible = seatedOn && ready;
    }
  };
  const seat = (kind, look) => {
    const c = cast.make(bodyKind(look)) ?? cast.make(kind);
    if (!c) return null;
    const [tall, x] = CREW[kind];
    c.group.scale.setScalar(tall / c.height);
    c.group.position.set(x, CREW.y, CREW.z);
    const undress = dress(c, look);
    c.group.traverse((o) => (o.userData.noPaint = true)); // (a paint job on the universe map's cruiser is the hull's, not theirs)
    const inkMat = detailed ? null : inkHull(c.group, crewInk * ink, { color: INK });
    hull.add(c.group);
    c.group.visible = false; // (till he's sat)
    const s = {
      c,
      look,
      fit: null,
      off() {
        undress();
        inkMat?.dispose();
        c.release?.(); // (what the cast made for him alone: the cast lasts the page, so it isn't freed with it)
        // his skeleton, its bone texture (he's out of the tree before any disposeTree of it reaches him)
        const bones = new Set();
        c.group.traverse((o) => o.isSkinnedMesh && o.skeleton && bones.add(o.skeleton));
        for (const k of bones) k.dispose();
        c.group.removeFromParent();
      },
    };
    // sat in his seat on his own sat clip, there at once (his animator's
    // base; a body that borrows its sat clip from the library has it a
    // moment later), then fitted under the glass, his hat and gear on
    // (and posed so now, for a page that never moves its clock: reduced motion's)
    let sitting = null;
    if (c.base) {
      sitting = c.base('sit', { fade: 0 });
      c.update(0, 0, 0, { dt: 0.1 });
    } else for (const [n, a] of Object.entries(c.act ?? {})) a.setEffectiveWeight(n === 'sit' ? 1 : 0);
    Promise.resolve(sitting).then(() => {
      if (gone || seats[kind] !== s) return;
      s.fit = sitUnder(c, x, dome, hull);
      share();
    });
    return s;
  };
  for (const kind of ['rick', 'morty']) seats[kind] = seat(kind, looks[kind]);
  const crew = () => Object.values(seats).filter(Boolean).map((s) => s.c);
  let life = {}; // (crewLife's: the flask's clock, the last fright)
  let lastT = null;
  let motion = {};
  let lean;
  const rand = seeded(0xf1a5);
  let latest = looks; // (the newest looks asked for: an older ask still loading gives way)
  // the dome is glass: everything above the rim, in the mesh's own units
  const finishOff = detailed ? finishCruiserExterior(body) : null;
  const glassY = detailed ? null : glassDome(body);
  // (its own copy of the hull's paint, glassDome's: the cast's stays on its one step)
  // (the look's own: the three steps are the toon look's to give, ./cruiser3d.js)
  if (fine && fineLight) body.traverse((o) => o.userData.glass && fineLight(o.userData.glass));
  const hullInk = detailed ? null : inkHull(body, (fine ? FINE.line : LINE) * ink, { clipY: glassY, color: INK });
  // the exhaust cans' glow
  const glowTex = fine ? glowMap() : glowTexture();
  const glowMat = new THREE.SpriteMaterial({ color: PLASMA, map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  let customGlow = null;
  const glowSize = fine ? FINE.glow : 0.7;
  const glows = CANS.map((p) => {
    const g = new THREE.Sprite(glowMat);
    g.position.set(...p);
    hull.add(g);
    return g;
  });

  const ship = new THREE.Group();
  ship.rotation.order = 'YXZ';
  ship.add(hull);
  return {
    group: ship,
    engines: glows, // the exhaust cans, for a scene that draws their exhaust
    // the cans' glow in another colour (a paint job's), or their own plasma with null
    tint(color) {
      customGlow = color;
      glowMat.color.set(color ?? PLASMA);
    },
    // Rick and Morty in their seats (false: they've got out)
    seated(on) {
      seatedOn = on;
      share();
    },
    // the wardrobe's new looks: whoever's changed is sat down again in his,
    // the cruiser and the other one as they are (a new body's model loaded
    // first; nothing else is)
    async setLooks(next) {
      latest = next;
      for (const kind of ['rick', 'morty']) {
        const look = next?.[kind];
        const was = seats[kind];
        if (!look || (was && JSON.stringify(was.look) === JSON.stringify(look))) continue;
        const asset = bodyAsset(look);
        if (!have.has(asset)) {
          await cast.load(null, [asset], { clips: ['sit', 'walk'] }).catch(() => {});
          have.add(asset);
        }
        if (gone || next !== latest) return;
        was?.off();
        seats[kind] = seat(kind, look); // (both shrunk again once he's sat: a bigger hat may need it)
        share();
      }
    },
    // t: seconds; dive: how steeply it's going down (0…1), for Morty's nerves
    drive(input) {
      motion = input;
    },
    update(t, { dive = 0, bank = 0 } = {}) {
      const dt = lastT == null ? 0 : Math.min(0.1, Math.max(0, t - lastT));
      lastT = t;
      if (seatedOn) life = crewLife({ rick: seats.rick?.c, morty: seats.morty?.c }, life, t, dt, dive, rand);
      for (const c of crew()) {
        if (c.anim) c.update(t, 0, 0);
        else {
          c.mixer?.update(c.last == null ? 0 : Math.min(0.1, Math.max(0, t - c.last)));
          c.last = t;
        }
      }
      lean = crewLean(lean, dt, { turn: bank, ...motion, dive });
      for (const kind of ['rick', 'morty']) {
        const s = seats[kind];
        if (!seatedOn || !s?.fit) continue;
        const { group } = s.c;
        const k = kind === 'morty' ? 1.12 : .78;
        // Tilt around the hips. The clip still owns the spine, arms and face.
        group.rotation.set(k * lean.pitch, 0, k * lean.roll);
        group.position.copy(s.fit.pos).sub(s.fit.at).multiplyScalar(group.scale.x / s.fit.scale).applyQuaternion(group.quaternion).add(s.fit.at);
      }
      glowMat.opacity = 0.75 + Math.sin(t * 19) * 0.15;
      if (customGlow == null) glowMat.color.copy(PLASMA).lerp(PLASMA_EDGE, 0.22 + 0.18 * Math.sin(t * 13));
      glows.forEach((g, i) => g.scale.setScalar(glowSize * (1 + Math.sin(t * 13 + i * 2) * 0.086)));
    },
    dispose() {
      gone = true;
      for (const s of Object.values(seats)) s?.off();
      finishOff?.();
      if (!keep) cast.dispose();
      hullInk?.dispose();
      body.traverse((o) => o.userData.glass?.dispose());
      glowTex.dispose();
      glowMat.dispose();
    },
  };
}
