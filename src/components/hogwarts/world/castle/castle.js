// The castle near: the plan (plan.js) built from the kit (parts.js) into a
// mesh a material (mesh.js, materials.js), so all of it is eight draws;
// the covered bridge in a group of its own (grounds/bridge.js sways it);
// the clock’s hands keeping the world’s time on both its faces and its
// pendulum swinging in the bay under the east one. Past FAR metres (far.js;
// on low, always) the near castle is put away and the far one drawn in its
// place, one draw; the two are never drawn together but for the moment of
// the swap.
//
//   createCastle({ house, tier, ground }) → {
//     group (the near castle, in a holder others may show or hide), far (the far castle’s mesh, the same), mirror (the far castle again, for the lake’s mirror), bridge: { group, frame },
//     materials, colliders (plan.js’s footprints), floors (its decks and stairs), doors (plan.js’s DOORS),
//     update(dt, camera, { hour, night, snow, wet }), near (whether the near castle is the one drawn),
//     stats: { near: triangles, far: triangles, draws }, ready, dispose() }
//   handAngles(hour) → { hour, minute } radians clockwise from twelve (pure)
//   swing(t) → the pendulum’s angle at t seconds (pure)

import * as THREE from 'three';
import { createMesh } from './mesh';
import { PARTS, coveredFrame } from './parts';
import { CLOCK, DOORS, LAMPS, PLAN, floors, footprints } from './plan';
import { lantern } from './dressing';
import { createFlags } from './flags';
import { createClockFace } from './clockFace';
import { FAR, createFarCastle } from './far';
import { createCastleMaterials } from './materials';
import { heightAt } from '../terrain';
import { CASTLE_FLOOR, placeById } from '../../rules/places';
import { seeded } from '../../../../lib/seeded';

const MATS = ['ashlar', 'dressed', 'rubble', 'slate', 'lead', 'glass', 'timber', 'iron', 'pane'];
// the parts that stand as models (world/placed.js), each with its model’s name
const MODELLED = new Map([['glasshouse', 'greenhouse'], ['boathouse', 'boathouse']]);
const PERIOD = 4.2; // s a swing there and back: a pendulum about four metres long
const SWING = 0.16; // radians each way
const FINE = 175; // m from the castle’s middle within which its fine work is drawn
const SHADOW_NEAR = 190; // m from the castle’s middle within which it casts
const FETCH_PAST = 90; // m past the near castle’s reach at which its scans are asked for
const HYSTERESIS = 25; // m: the swap back to near waits this much closer, so it never flickers on the line

export function handAngles(hour) {
  const h = ((hour % 12) + 12) % 12;
  return { hour: (h / 12) * Math.PI * 2, minute: (h % 1) * Math.PI * 2 };
}
export const swing = (t) => SWING * Math.sin((t / PERIOD) * Math.PI * 2);

export function createCastle({ house = null, tier = 'high', ground = heightAt } = {}) {
  const materials = createCastleMaterials({ house, tier });
  const group = new THREE.Group();
  group.name = 'hogwarts:castle';
  const shadows = tier !== 'low';

  // the castle, every part but the covered bridge, a mesh a material
  const mesh = createMesh();
  // (the fine work, the windows’ surrounds and mullions, the string courses, the corbels and the buttresses’
  // set-offs, in a mesh of its own: drawn only from within FINE metres, where it is more than a pixel, and into
  // no shadow cascade, where it was most of the castle’s triangles three times over)
  const fineMesh = createMesh();
  const ctx = { mesh, fine: fineMesh, ground, far: false, rng: seeded(7) };
  // (the greenhouses and the boathouse are models, stood by world/placed.js; the far castle keeps its own of them)
  for (const p of PLAN) if (p.kind !== 'covered' && !MODELLED.has(p.kind)) PARTS[p.kind](ctx, p);
  // (the lanterns at the doors and gates: in the castle’s own iron and glass, so no draw of their own)
  for (const l of LAMPS) lantern(mesh, l);
  const geometries = mesh.geometries();
  let triangles = 0;
  for (const name of MATS) {
    const g = geometries[name];
    if (!g) continue;
    const m = new THREE.Mesh(g, materials[name]);
    m.name = `castle:${name}`;
    // (what glows or lets the light through casts nothing)
    m.castShadow = shadows && name !== 'glass' && name !== 'pane';
    m.receiveShadow = shadows;
    if (name === 'pane') m.renderOrder = 2;
    group.add(m);
    triangles += g.attributes.position.count / 3;
  }

  const fine = new THREE.Group();
  fine.name = 'castle:fine';
  const fineGeos = fineMesh.geometries();
  for (const [name, g] of Object.entries(fineGeos)) {
    const m = new THREE.Mesh(g, materials[name]);
    m.name = `castle:fine:${name}`;
    m.castShadow = false;
    m.receiveShadow = shadows;
    fine.add(m);
    triangles += g.attributes.position.count / 3;
  }
  group.add(fine);
  let fineOn = true;
  // (the pennants on the lesser towers, one draw, in the wind on the materials’ clock: mid and up)
  const flags = tier === 'low' ? null : createFlags({ house, time: materials.uniforms.uTime });
  if (flags) group.add(flags.mesh);
  // the covered bridge, in its own group from its west gate, turned and tilted to the stone circle
  const spec = PLAN.find((p) => p.kind === 'covered');
  const frame = coveredFrame(spec);
  const bridgeMesh = createMesh();
  PARTS.covered({ mesh: bridgeMesh, ground, far: false, local: true, rng: seeded(9) }, spec);
  const bridge = new THREE.Group();
  bridge.name = 'castle:covered-bridge';
  bridge.position.set(...spec.from);
  bridge.rotation.order = 'YZX';
  bridge.rotation.set(0, frame.yaw, frame.pitch);
  for (const [name, g] of Object.entries(bridgeMesh.geometries())) {
    const m = new THREE.Mesh(g, materials[name]);
    m.castShadow = shadows;
    m.receiveShadow = shadows;
    bridge.add(m);
    triangles += g.attributes.position.count / 3;
  }
  group.add(bridge);

  // the clock’s hands on each face, and the pendulum hung in the bay under the east face
  const hands = [];
  // (the dial painted and the hands cut as gilt spades: clockFace.js; the tower’s kit draws only the plain disc under it)
  const clockFace = createClockFace({ r: CLOCK.face.r, night: materials.uniforms.uNight });
  const handGeo = clockFace.hands;
  const handMat = clockFace.handMaterial;
  const faceOf = (name) => {
    const turn = name === 'right' ? Math.PI / 2 : name === 'left' ? -Math.PI / 2 : name === 'front' ? 0 : Math.PI;
    const out = CLOCK.w / 2 + 0.3;
    return { turn, at: [CLOCK.at[0] + Math.sin(turn) * out, CLOCK_Y(CLOCK.face.y), CLOCK.at[1] + Math.cos(turn) * out] };
  };
  for (const name of CLOCK.face.faces) {
    const f = faceOf(name);
    const pivot = new THREE.Group();
    pivot.position.set(...f.at);
    pivot.rotation.y = f.turn;
    const hour = new THREE.Mesh(handGeo.hour, handMat);
    const minute = new THREE.Mesh(handGeo.minute, handMat);
    minute.position.z = 0.14;
    const dial = clockFace.disc();
    dial.position.z = -0.15;
    pivot.add(dial, hour, minute);
    group.add(pivot);
    hands.push({ hour, minute, sign: 1 });
  }
  const bay = faceOf(CLOCK.bay.faces[0]);
  const pendulum = new THREE.Group();
  pendulum.position.set(bay.at[0] - Math.sin(bay.turn) * 0.6, CLOCK_Y(CLOCK.bay.y + CLOCK.bay.h - 2.2), bay.at[2] - Math.cos(bay.turn) * 0.6);
  pendulum.rotation.y = bay.turn;
  const rodLen = CLOCK.bay.h - 5.2;
  const rod = new THREE.Mesh(new THREE.BoxGeometry(0.14, rodLen, 0.14).translate(0, -rodLen / 2, 0), materials.lead);
  const bob = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.3, 24).rotateX(Math.PI / 2).translate(0, -rodLen, 0), materials.lead);
  const swinger = new THREE.Group();
  swinger.add(rod, bob);
  pendulum.add(swinger);
  group.add(pendulum);

  // the far castle, its windows on the near castle’s night
  // (its greenhouses and boathouse each a mesh of their own, put away by the grounds while the model stands
  // there: built into the one mesh they stood inside the models wherever the far castle was drawn)
  const far = createFarCastle({ house, ground, night: materials.uniforms.uNight, eye: materials.uniforms.uEye, apart: [...MODELLED.keys()] });
  far.mesh.castShadow = false;
  // (on high and ultra it takes the far shadow, grounds' farShadow.js: its towers shadow its roofs at any distance)
  far.mesh.traverse((o) => o.isMesh && (o.receiveShadow = tier === 'high' || tier === 'ultra'));
  const farTriangles = far.mesh.geometry.attributes.position.count / 3;

  const centre = placeById('castle').at;
  const OWLERY = placeById('owlery').at;
  const reach = FAR[tier] ?? FAR.high;
  let near = reach > 0 && materials.loaded;
  let t = 0;
  const show = () => {
    group.visible = near;
    far.mesh.visible = !near;
  };
  // (what the grounds put in the scene, and what others show and hide whole, the arrival on its lake and a
  // room while you are in it: the choice of near or far is made one level in, so showing the castle again
  // never brings back the one put away. On low, the arrival’s boats drew both, the near castle’s 134,000
  // triangles over the far one’s 12,000)
  const holder = new THREE.Group();
  holder.name = 'hogwarts:castle:near';
  holder.add(group);
  const farHolder = new THREE.Group();
  farHolder.name = 'hogwarts:castle:far-holder';
  farHolder.add(far.mesh);
  // the castle the lake mirrors: the far castle’s one draw, always (grounds.js puts it on the mirror’s
  // layer alone). The near castle, mirrored, was drawn a second time every frame for a picture the
  // water ripples to pieces.
  const mirror = new THREE.Mesh(far.full, far.mesh.material);
  mirror.name = 'hogwarts:castle:mirror';
  // and it casts only from near by: the cascades reach sixty metres from the eye, and from the lawn it
  // was drawn into each of them for shadows that fall nowhere in them
  const casters = [];
  group.traverse((o) => o.isMesh && o.castShadow && casters.push(o));
  let casting = true;
  show();

  return {
    group: holder,
    far: farHolder,
    // the far castle’s modelled parts, { model, mesh }: each to be hidden while its model is drawn (grounds.js)
    farPieces: Object.entries(far.pieces).map(([kind, mesh]) => ({ model: MODELLED.get(kind), mesh })),
    mirror,
    bridge: { group: bridge, frame, from: spec.from, to: spec.to },
    materials,
    // (and the lanterns’ standards: iron you walk round, not through)
    colliders: [...footprints(), ...LAMPS.filter((l) => l.kind === 'post').map((l) => ({ id: l.id, kind: 'circle', at: [l.foot[0], l.foot[2]], r: 0.3 }))],
    floors: floors(),
    doors: DOORS,
    get near() {
      return near;
    },
    stats: { near: Math.round(triangles), far: Math.round(farTriangles), draws: group.children.length },
    ready: materials.ready,
    update(dt, camera, { hour = null, night = null, snow = null, wet = null } = {}) {
      t += dt;
      materials.update(dt);
      materials.set({ night, snow, wet });
      if (camera && reach > 0) {
        const d = Math.hypot(camera.position.x - centre[0], camera.position.z - centre[1]);
        // (the stone’s scans, the first time the castle is in reach: by the eye’s whole distance, since the
        // arrival’s station stands far under the grounds, over which it would otherwise count as near)
        if (!materials.loaded && Math.hypot(d, camera.position.y - CASTLE_FLOOR) < reach + FETCH_PAST) materials.fetch();
        // (the Owlery stands off on its knoll: its fine work by its own distance)
        const dOwl = Math.hypot(camera.position.x - OWLERY[0], camera.position.z - OWLERY[1]);
        const wantFine = Math.min(d, dOwl + FINE - 120) < (fineOn ? FINE + HYSTERESIS : FINE);
        if (wantFine !== fineOn) fine.visible = fineOn = wantFine;
        const cast = d < (casting ? SHADOW_NEAR + HYSTERESIS : SHADOW_NEAR);
        if (cast !== casting) {
          casting = cast;
          for (const o of casters) o.castShadow = cast;
        }
        // (and the near castle only once its stone is in: the far cut carries until then, so it never stands bare)
        const want = materials.loaded && (near ? d < reach : d < reach - HYSTERESIS);
        if (want !== near) {
          near = want;
          show();
        }
      }
      if (!near) return;
      if (hour != null) {
        const a = handAngles(hour);
        // (seen from outside, a hand turns clockwise: about the face’s outward axis, negatively)
        for (const h of hands) {
          h.hour.rotation.z = -a.hour;
          h.minute.rotation.z = -a.minute;
        }
      }
      swinger.rotation.z = swing(t);
    },
    dispose() {
      for (const g of Object.values(geometries)) g.dispose();
      for (const g of Object.values(fineGeos)) g.dispose();
      bridge.traverse((o) => o.geometry?.dispose());
      clockFace.dispose();
      rod.geometry.dispose();
      bob.geometry.dispose();
      far.dispose();
      flags?.dispose();
      materials.dispose();
    },
  };
}

// a height on the clock tower over the castle’s floor
const CLOCK_Y = (y) => CASTLE_FLOOR + y;

