// What comes out of the Curve Rift's portal, drawn (portalSpillPlan.js has
// when and where; portalSpillProps.js the things): somebody's things flung
// out of the goo and tumbling off, still green with it for a moment, and now
// and then a ship that noses out, looks about and is away. Each leaves
// toward the viewer and keeps that course as the viewer moves.
//
// Nothing is built or drawn till the camera is near (SPILL.see): from across
// the map it costs nothing. Near, it is a draw a thing (six at once, three on
// a small device, and up to three more that were asked for) and one ship at
// a time, each the fleet's own model.
//
// createPortalSpill(parent, { small, at, r, make, trickle }) → { group, update(t, camera) → how many came out this frame, throwOut(kind), dispose() }
// at, r: the portal's place in `parent`, and its radius as drawn. trickle:
// which portal's own (portalSpillPlan.js's TRICKLES; the rift's unless told). make(kind):
// a ship of the fleet's (glbFleet.js: { group, fit, update(t), dispose() },
// nose along +z). throwOut(kind): that thing or ship, now, whatever the
// trickle was about to send (the map's oddities ask: oddityScene.js); true
// if it is a kind there is (any portal's).
//
// The rift's nine models (portalSpillModels.js) are thrown the same way, from
// the same places in the pool, but drawn as themselves: loaded the first time
// one is thrown (portalSpillModelLoad.js; till then that one is not seen), lit
// by the map's own light, and at their real size beside the couch.

import * as THREE from 'three';
import { ALL_SHIPS, ALL_THINGS, SPILL, TRICKLES, seedOf, shipAt, shipPath, thingPath, thingsAt } from './portalSpillPlan';
import { PROPS } from './portalSpillProps';
import { loadModelThing } from './portalSpillModelLoad';
import { MODEL_KINDS, isModelThing, modelScale } from './portalSpillModels';

const GOO = new THREE.Color(0.5, 1.9, 0.62); // a thing fresh out of the portal: its own colours under this
// The portal's own light on a thing it threw out: the thing stays drawn (its tones are painted on it,
// portalSpillProps.js), and the side of it that faces the portal takes the gas's green besides, as much as a
// disc of that light the portal's size gives at the thing's distance (1 at the face, a half one radius out, a
// fifth at two), so it sits in the light it came out of. The light is the light face's gas (lib/three/rickPortal.js).
export const GLOW = Object.freeze({ colour: Object.freeze([0.13, 1.0, 0.09]), gain: 1.1 });
export const glowAt = (radii) => GLOW.gain / (1 + radii * radii);
function lit(shader) {
  shader.uniforms.uPortal = this.userData.portal;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nuniform vec4 uPortal;\nvarying float vPortal;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPortal = max(dot(normal, uPortal.xyz), 0.0) * uPortal.w;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vPortal;')
    .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb *= 1.0 + vec3(${GLOW.colour.map((x) => x.toFixed(2)).join(', ')}) * vPortal;`);
}
const CLEAN = new THREE.Color(1, 1, 1);
const FRONT = new THREE.Vector3(0, 0, 1);
const ASKED = 3; // how many asked-for things can be out at once (a rush of them)

export function createPortalSpill(parent, { small = false, at, r, make, trickle = TRICKLES.rift }) {
  const group = new THREE.Group();
  group.name = 'portal-spill';
  group.position.set(...at);
  group.visible = false;
  parent.add(group);
  const owned = [];
  const own = (x) => (owned.push(x), x);
  const most = small ? SPILL.thing.mostSmall : SPILL.thing.most;
  const geos = {}; // a thing's geometry, built the first time one is thrown
  const geoOf = (kind) => (geos[kind] ??= own(PROPS[kind]()));
  // the pool: a place for each of the trickle's, and a few more for things that were asked for
  const things = Array.from({ length: most + ASKED }, () => {
    const mesh = new THREE.Mesh(undefined, own(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })));
    mesh.material.userData.portal = { value: new THREE.Vector4() }; // the way to the portal in the thing's own frame, and how much of its light reaches
    mesh.material.onBeforeCompile = lit;
    mesh.visible = false;
    group.add(mesh);
    return mesh;
  });
  const berth = new THREE.Group(); // where the one ship is
  berth.visible = false;
  group.add(berth);
  // a place in the pool holding one of the nine models: drawn where its mesh would be, the mesh hidden
  const held = new THREE.Group();
  held.name = 'portal-spill-models';
  group.add(held);
  const holders = things.map(() => {
    const g = new THREE.Group();
    g.visible = false;
    g.userData = { kind: null, copies: {} };
    held.add(g);
    return g;
  });
  const loaded = {}; // kind → { root } once loaded, null while on its way
  let gone = false;
  const modelOf = (kind) => {
    if (!(kind in loaded)) {
      loaded[kind] = null;
      loadModelThing(kind).then((x) => {
        if (gone) return;
        if (x) loaded[kind] = x;
        else delete loaded[kind];
      });
    }
    return loaded[kind];
  };
  const COUCH = (SPILL.thing.size[0] + SPILL.thing.size[1]) / 2; // (how long a couch is thrown, on the average, in radii)
  const dress = (j) => {
    const mesh = things[j];
    const holder = holders[j];
    const kind = mesh.userData.model;
    if (!kind || !mesh.userData.out) return (holder.visible = false);
    const got = modelOf(kind);
    if (holder.userData.kind !== kind) {
      holder.clear();
      holder.userData.kind = null;
      if (got) {
        holder.add((holder.userData.copies[kind] ??= got.root.clone(true)));
        holder.userData.kind = kind;
      }
    }
    holder.position.copy(mesh.position);
    holder.quaternion.copy(mesh.quaternion);
    holder.scale.setScalar(Math.max(1e-4, modelScale(kind, COUCH * r) * mesh.userData.grown));
    holder.visible = holder.userData.kind === kind;
    mesh.visible = false;
  };
  const models = new Map(); // kind → the fleet's model, kept once made
  let shown = null; // the kind in the berth
  const asked = { things: new Array(ASKED).fill(null), ship: null }; // each: { kind, from, seed }
  let shipFree = 0; // when the trickle may send its next ship (not over one that was asked for)
  let now = 0;
  let asks = 0;
  const last = new Array(most + ASKED + 1).fill(null); // what each place held last frame (the pool, the asked-for things, the ship): a new one is one come out
  const launch = last.map(() => new THREE.Quaternion());
  const face = new THREE.Matrix4();
  const aim = new THREE.Quaternion();
  const place = (j, what, mesh) => {
    const fresh = what !== null && what !== last[j];
    last[j] = what;
    if (fresh) launch[j].copy(aim);
    if (what !== null) {
      mesh.position.applyQuaternion(launch[j]);
      mesh.quaternion.premultiply(launch[j]);
    }
    return fresh ? 1 : 0;
  };

  // the portal's light on a thing where it now is: the portal is the group's own origin
  const back = new THREE.Vector3();
  const unturn = new THREE.Quaternion();
  const glow = (mesh) => {
    if (!mesh.visible) return;
    const far = mesh.position.length();
    back.copy(mesh.position).multiplyScalar(far > 0 ? -1 / far : 0).applyQuaternion(unturn.copy(mesh.quaternion).invert());
    mesh.material.userData.portal.value.set(back.x, back.y, back.z, glowAt(far / r));
  };

  const eye = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const euler = new THREE.Euler();
  const roll = new THREE.Quaternion();
  const putThing = (mesh, kind, seed, age) => {
    const p = thingPath(seed, age);
    const model = isModelThing(kind);
    mesh.userData.model = model ? kind : null;
    mesh.userData.grown = p.grown;
    mesh.userData.out = p.grown > 0;
    if (model) modelOf(kind); // (asked for as it sets out, so it is there by the time it has grown)
    else mesh.geometry = geoOf(kind);
    mesh.position.set(p.at[0] * r, p.at[1] * r, p.at[2] * r);
    mesh.rotation.set(...p.turn);
    mesh.scale.setScalar(Math.max(1e-4, p.size * r * p.grown));
    mesh.material.color.copy(CLEAN).lerp(GOO, p.goo);
    mesh.visible = p.grown > 0;
  };
  const putShip = (kind, seed, age, t) => {
    if (shown !== kind) {
      if (shown) berth.remove(models.get(shown).group);
      if (!models.has(kind)) models.set(kind, make(kind));
      berth.add(models.get(kind).group);
      shown = kind;
    }
    const model = models.get(kind);
    const p = shipPath(seed, age);
    berth.position.set(p.at[0] * r, p.at[1] * r, p.at[2] * r);
    // its nose the way it goes, shaken about that as it comes through
    berth.quaternion.setFromUnitVectors(FRONT, dir.set(...p.dir)).multiply(roll.setFromEuler(euler.set(0, 0, p.roll)));
    berth.scale.setScalar(Math.max(1e-4, p.size * r * p.grown * (model.fit ?? 1)));
    berth.visible = p.grown > 0;
    model.update?.(t);
  };

  return {
    group,
    update(t, camera) {
      now = t;
      // (the portal rides round with Rick and Morty's world: `at` is its own array, moved in place)
      group.position.set(at[0], at[1], at[2]);
      if (!camera) return 0;
      // (out of sight from far off: nothing drawn, nothing worked out)
      parent.worldToLocal(camera.getWorldPosition(eye));
      const near = eye.distanceTo(group.position) < SPILL.see;
      group.visible = near;
      if (!near) return 0;
      let out = 0;
      // The mouth turns toward the pilot. Only a new arrival takes its aim.
      aim.setFromRotationMatrix(face.lookAt(eye, group.position, group.up));

      thingsAt(t, most, trickle).forEach((x, j) => {
        if (x) putThing(things[j], x.kind, x.slot, x.age);
        else (things[j].visible = false), (things[j].userData.out = false);
        out += place(j, x ? x.slot : null, things[j]);
        dress(j);
        glow(things[j]);
      });
      asked.things.forEach((a, i) => {
        const mesh = things[most + i];
        const age = a ? (t - a.from) / SPILL.thing.life : 1;
        if (age >= 0 && age < 1) putThing(mesh, a.kind, a.seed, age);
        else {
          mesh.visible = false;
          mesh.userData.out = false;
          asked.things[i] = null;
        }
        out += place(most + i, asked.things[i], mesh);
        dress(most + i);
        glow(mesh);
      });

      const s = asked.ship;
      const sAge = s ? (t - s.from) / SPILL.ship.life : 1;
      let ship = null; // the one that is out: an asked-for one, or the trickle's (its slot)
      if (sAge >= 0 && sAge < 1) {
        putShip(s.kind, s.seed, sAge, t);
        ship = s;
      } else {
        asked.ship = null;
        // (the trickle's own: only one that set out after the last asked-for ship had gone)
        const next = shipAt(t, trickle);
        if (next && next.slot * trickle.ship >= shipFree) {
          putShip(next.kind, next.slot, next.age, t);
          ship = next.slot;
        } else berth.visible = false;
      }
      out += place(most + ASKED, ship, berth);
      return out;
    },
    throwOut(kind) {
      const seed = 1000 + Math.floor(seedOf(asks++, 31) * 9000);
      if (ALL_THINGS.includes(kind) || MODEL_KINDS.includes(kind)) {
        // (a free place, or the one that has been out longest)
        let i = asked.things.indexOf(null);
        if (i < 0) i = asked.things.reduce((oldest, a, j) => (a.from < asked.things[oldest].from ? j : oldest), 0);
        asked.things[i] = { kind, from: now, seed };
      }
      else if (ALL_SHIPS.includes(kind)) {
        asked.ship = { kind, from: now, seed };
        shipFree = now + SPILL.ship.life;
      } else return false;
      return true;
    },
    dispose() {
      gone = true;
      parent.remove(group);
      for (const x of owned) x.dispose();
      for (const model of models.values()) model.dispose?.();
      models.clear();
    },
  };
}
