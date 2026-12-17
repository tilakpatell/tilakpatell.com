// The fight, drawn: the enemy's ships as the galaxy's own models at their true lengths, every bolt
// a lit volume (lib/three/bolts.js's: a core past the bloom's threshold inside shells of its own
// colour), all of a kind in one instanced draw; a pool of real lights handed each frame to the
// bolts and blasts that light most of the screen, so a bolt lights the hull it leaves and the ship
// it passes; hits as fireballs (lib/three/explosions.js) with their own light; and a hit on a
// shield drawn on the shield's own shape, a shell round the ship that shows only where it is struck.
//
//   BOLT_LOOK: each kind's size (metres) and light (candela, reach); SIDE_COLOUR, ION_COLOUR, colourOf:
//     its colour (linear, past white) by whose it is; sideOf(bolt, sides) → 'empire' | 'rebel'
//   boltLights(bolts, cap, sides) → candidates for the pool (pure): the newest `cap` bolts of each kind,
//     each lighting in its own side's colour
//   shieldSize(metres) → [x, y, z] the shell's half sizes for a ship that long (pure)
//   createFightDraw({ scene, fight, loadFoe, tier, hull, watch }) → { update(dt, camera, height), dispose() }
//     with `hull` (the ship's own drawn frame) and `watch`, the enemy's hits on the ship are drawn too:
//     a mark struck white-hot on the plating where it landed, cooling as it rides with the ship (a
//     ripple in its place while the shields stand: lib/three/fx/hullScars.js), a burst there, and a
//     fire that keeps burning, with its light, on every system knocked out (lib/capital/systems.js's scarsOf)
//     with `model` (the hull lane's root) too, the hull's eight turrets are turned, recoiled and fired
//     from (./turretsAim.js), and each new mark of scarsOf is burnt into the plating by the hull
//     lane's scar (lib/three/hullSurface.js)
//     a foe whose model has its own turrets (loadFoe's userData.turrets) has each turned toward the ship
//     at FOE_SLEW, and darkened once that gun is knocked out (battle.js's gunHealth)
//     `frame`: the group the fight is hung in where its space is not the scene's own (the bridge's:
//     ./bridgeGlass.js), for what is worked out in the world
//   FIRE_EVERY: seconds between a burning system's bursts

import { elevation, slewTo } from './foeAim';
import * as T from 'three';
import { chainOf } from '../../../lib/three/fx/blastChain';
import { boltGeometry, boltMaterials } from '../../../lib/three/bolts';
import { createExplosions } from '../../../lib/three/explosions';
import { createHullScars, scarTexture } from '../../../lib/three/fx/hullScars';
import { choose, createLightPool } from '../../../lib/three/light/lightPool';
import { scarsOf } from '../../../lib/capital/systems';
import { scar } from '../../../lib/three/hullSurface';
import { mountsOf } from './damageRules';
import { createTurretsAim } from './turretsAim';
import { fromShip } from './space';

// A bolt is coloured by whose it is, as the films': Imperial fire green, Rebel and Separatist fire red,
// Republic fire blue (a foe's own side, where the galaxy names it: bolt.side), and ion fire
// blue-white whoever's (the owner, 2026-12-15: "make sure the actual bullets and stuff are correct").
export const SIDE_COLOUR = Object.freeze({ empire: Object.freeze([0.35, 6.5, 0.55]), rebel: Object.freeze([6.5, 0.4, 0.3]), republic: Object.freeze([0.45, 1.5, 6.5]), separatist: Object.freeze([6.5, 0.4, 0.3]) });
export const ION_COLOUR = Object.freeze([1.6, 3.4, 6.5]);
export const BOLT_LOOK = Object.freeze({
  heavy: Object.freeze({ radius: 1.5, length: 70, max: 192, candela: 90000, reach: 320, blast: 34 }),
  defence: Object.freeze({ radius: 0.45, length: 22, max: 384, candela: 9000, reach: 90, blast: 7 }),
  ion: Object.freeze({ radius: 2.2, length: 46, max: 96, candela: 70000, reach: 300, blast: 42 }),
  // a fighter's own guns
  fighter: Object.freeze({ radius: 0.3, length: 14, max: 192, candela: 4000, reach: 60, blast: 5 }),
});
// whose a bolt is: the ship's own and her squadron's are hers; the enemy's are the other side's
export const sideOf = (bolt, { own = 'empire', enemy = 'rebel' } = {}) => (bolt.by === 'ship' || bolt.by === 'strike' ? own : (bolt.side ?? enemy));
export const colourOf = (kind, side) => (kind === 'ion' ? ION_COLOUR : SIDE_COLOUR[side] ?? SIDE_COLOUR.empire);
export const FIRE_EVERY = 0.7;
// radians a second a foe's own turret turns at
export const FOE_SLEW = 0.5;
// a hull section's blast: the size of each burst its chain walks along it (metres, before the chain's own spread)
export const SECTION_BLAST = 70;
const TAU = Math.PI * 2;
export const POOL = Object.freeze({ low: 4, mid: 6, high: 8, ultra: 10 });

export function boltLights(bolts, cap = 12, sides = undefined) {
  const out = [];
  const seen = { heavy: 0, defence: 0, ion: 0, fighter: 0 };
  for (let i = bolts.length - 1; i >= 0; i--) {
    const b = bolts[i];
    if (seen[b.kind]++ >= cap) continue;
    const look = BOLT_LOOK[b.kind];
    out.push({ at: { x: b.at[0], y: b.at[1], z: b.at[2] }, colour: colourOf(b.kind, sideOf(b, sides)).map((c) => c / 6.5), strength: look.candela, reach: look.reach });
  }
  return out;
}

export const shieldSize = (metres) => [metres * 0.36, metres * 0.2, metres * 0.56];

const SHELL_VERT = 'varying vec3 vLocal; varying vec3 vNormal; varying vec3 vView; void main() { vLocal = normalize(position); vNormal = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vView = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }';
const SHELL_FRAG = `uniform vec4 uHits[4]; varying vec3 vLocal; varying vec3 vNormal; varying vec3 vView;
  void main() {
    float light = 0.0;
    for (int i = 0; i < 4; i++) {
      float age = uHits[i].w;
      if (age < 0.0 || age > 1.2) continue;
      float d = acos(clamp(dot(vLocal, uHits[i].xyz), -1.0, 1.0));
      // the flash where it struck, and a ring running out over the shell from it
      float flash = exp(-d * d * 90.0) * exp(-age * 9.0) * 6.0;
      float ring = exp(-pow((d - age * 1.1) * 14.0, 2.0)) * (1.0 - age / 1.2);
      light += flash + ring * 0.9;
    }
    float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vView))), 2.0);
    gl_FragColor = vec4(vec3(0.5, 0.85, 1.6) * light * (0.55 + rim), 1.0);
  }`;

export function createFightDraw({ scene, fight, loadFoe = null, tier = 'high', hull = null, watch = null, model = null, frame = null }) {
  const { battle } = fight;
  const meshes = {};
  const counts = {};
  const dummy = new T.Object3D();
  const way = new T.Vector3();
  // one instanced draw a kind and a side (an ion bolt is one colour, so one draw)
  const sides = { own: fight.side ?? 'empire', enemy: fight.enemy ?? 'rebel' };
  const keyOf = (b) => (b.kind === 'ion' ? 'ion' : `${b.kind}:${sideOf(b, sides)}`);
  for (const [kind, look] of Object.entries(BOLT_LOOK)) {
    for (const side of kind === 'ion' ? [null] : Object.keys(SIDE_COLOUR)) {
      const mesh = new T.InstancedMesh(boltGeometry(look.radius, look.length), boltMaterials(new T.Color(...colourOf(kind, side))), look.max);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.renderOrder = 4;
      scene.add(mesh);
      meshes[side ? `${kind}:${side}` : kind] = mesh;
    }
  }
  const pool = createLightPool(scene, POOL[tier] ?? 8);
  // (its blasts in metres: a fighter's under 25, a freighter's under 120, a hull section's past it; each as big and as
  // slow as its fireball, lib/three/fx/blastPlan.js's blastScale)
  const blasts = createExplosions({ parent: scene, small: tier === 'low', pool: tier === 'low' ? 6 : 10, level: tier, kindOf: (m) => (m < 25 ? 'fighter' : m < 120 ? 'freighter' : 'section'), metresOf: (m) => m });
  // a broken section's blasts still to come, each at its own moment of the draw's clock
  const chained = [];
  const chains = [];
  let clock = 0;
  const shellGeo = new T.SphereGeometry(1, 48, 32);
  const drawn = new Map(); // foe id → { root, shell, hits, at }
  const marks = hull ? createHullScars({ texture: scarTexture(), max: tier === 'low' ? 16 : 28, scorch: true }) : null;
  const at = new T.Vector3(), out = new T.Vector3(), aimAt = new T.Vector3(), local = new T.Vector3();
  let burn = 0;
  // the hull's own turrets worked, and its standing damage burnt into its plating (the hull lane's scar)
  const turrets = model && watch ? createTurretsAim({ model, watch, fight }) : null;
  const scarred = new Set();
  const glows = [];
  const eye = new T.Vector3();
  let dead = false;

  function add(foe) {
    const root = new T.Group();
    scene.add(root);
    const row = { root, shell: null, hits: null, slot: 0, foe };
    if (!foe.small) {
      const hits = [0, 1, 2, 3].map(() => new T.Vector4(0, 1, 0, -1));
      const shell = new T.Mesh(shellGeo, new T.ShaderMaterial({ uniforms: { uHits: { value: hits } }, vertexShader: SHELL_VERT, fragmentShader: SHELL_FRAG, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }));
      shell.scale.fromArray(shieldSize(foe.metres ?? foe.radius * 3));
      shell.renderOrder = 5;
      shell.visible = false;
      root.add(shell);
      row.shell = shell;
      row.hits = hits;
    }
    drawn.set(foe.id, row);
    loadFoe?.(foe.kind).then(
      (model) => {
        if (!model) return;
        if (dead || !drawn.has(foe.id)) return;
        model.scale.setScalar(foe.metres ?? foe.radius * 3);
        model.traverse((o) => {
          if (o.isMesh) o.castShadow = o.receiveShadow = true;
        });
        root.add(model);
        row.turrets = model.userData.turrets ?? [];
      },
      () => {},
    );
  }

  return {
    update(dt, camera, height = 720) {
      clock += Math.max(0, dt);
      for (let i = chained.length - 1; i >= 0; i--) {
        if (chained[i].t > clock) continue;
        blasts.burst(new T.Vector3().fromArray(chained[i].at), chained[i].size, null);
        chained.splice(i, 1);
      }
      turrets?.update(dt);
      // the enemy, where the battle has them, each heading the way it moves
      for (const foe of battle.foes) {
        if (!drawn.has(foe.id)) add(foe);
        const { root } = drawn.get(foe.id);
        root.position.fromArray(foe.at);
        way.fromArray(foe.velocity);
        if (way.lengthSq() > 1) root.lookAt(way.multiplyScalar(-1).add(root.position)); // (lookAt points +z at it: the bow is −z)
      }
      // the ship's own squadron, out: the fleet's TIE, each heading the way it flies
      for (const fr of battle.friends) {
        if (!drawn.has(fr.id)) add({ ...fr, small: true, metres: 7.24 });
        const { root } = drawn.get(fr.id);
        root.position.fromArray(fr.at);
        way.fromArray(fr.velocity);
        if (way.lengthSq() > 1) root.lookAt(way.multiplyScalar(-1).add(root.position));
      }
      // a foe's own turrets, where its model has them: each turned toward the ship it fires on, and gone dark once knocked out
      if (watch) {
        // (the ship's place in the world: through the group the fight hangs in, where it hangs in one)
        aimAt.fromArray(watch.pose.at);
        if (frame) frame.localToWorld(aimAt);
        for (const row of drawn.values()) {
          if (!row.turrets?.length) continue;
          for (const t of row.turrets) {
            const alive = !row.foe.gunHealth || t.gun < 0 || row.foe.gunHealth[t.gun] > 0;
            if (!alive) {
              if (!t.dark) {
                // (its own copy of the material, so its neighbours keep their light)
                const mesh = t.pivot.children[0];
                mesh.material = mesh.material.clone();
                mesh.material.color.multiplyScalar(0.18);
                if (mesh.material.emissive) mesh.material.emissive.setScalar(0);
                t.dark = true;
              }
              continue;
            }
            // (the way to the ship in the mount's own frame, whose y is the foe's up)
            t.mount.worldToLocal(local.copy(aimAt));
            const want = Math.atan2(local.x, local.z) - Math.atan2(t.rest[0], t.rest[2]);
            const off = ((((want - t.pivot.rotation.y + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
            t.pivot.rotation.y += Math.sign(off) * Math.min(Math.abs(off), FOE_SLEW * dt);
            // (a gun with barrels of its own lifts them to the ship: the kit's, +x down, so up is −x)
            if (t.barrels) t.barrels.rotation.x = -slewTo(-t.barrels.rotation.x, elevation(local, t.pitch), FOE_SLEW * dt);
          }
        }
      }
      for (const e of fight.drain()) {
        const look = BOLT_LOOK[e.kind];
        if (e.type === 'part') {
          // a hit on one of its guns: on the shield while that stands, on the gun itself after, and a larger burst as it goes
          blasts.burst(way.fromArray(e.at), look.blast * (e.out ? 2.2 : e.shield ? 0.5 : 1), e.shield ? [0.5, 0.8, 1.6] : null);
          continue;
        }
        if (e.type === 'struck') {
          if (marks) {
            // on the plating where it landed, facing out from the ship's middle
            at.fromArray(e.local);
            out.copy(at).sub(way.set(0, 40, 200)).normalize();
            marks.add(hull, at, out, { size: look.blast * (e.shield ? 3 : 1.6), life: e.shield ? 1.2 : 5, shield: e.shield });
          }
          blasts.burst(way.fromArray(e.at), look.blast * (e.shield ? 0.4 : 1), e.shield ? [0.5, 0.8, 1.6] : null);
          continue;
        }
        if (e.type === 'section-break') {
          // a hull section going: the damage lane's chain of blasts walked along it (lib/three/fx/blastChain.js)
          for (const b of chainOf(e.at, { seed: chains.length + 1, size: 1 })) chained.push({ at: b.at, t: clock + b.t, size: SECTION_BLAST * b.size });
          chains.push(e.id);
          continue;
        }
        if (e.type === 'fighter-hit') {
          // on the flown fighter: a small burst where it was met
          blasts.burst(way.fromArray(e.at), look.blast * 0.5, null);
          continue;
        }
        if (!e.foe) continue;
        const row = drawn.get(e.foe.id);
        if (e.type === 'kill') {
          blasts.burst(way.fromArray(e.foe.at), (e.foe.metres ?? 20) * 0.9, null);
          if (row) {
            scene.remove(row.root);
            row.shell?.material.dispose();
            drawn.delete(e.foe.id);
          }
          continue;
        }
        if (e.shield && row?.hits) {
          // on the shield's own shape: the way from the ship's middle to where the bolt met it
          const h = row.hits[row.slot = (row.slot + 1) % 4];
          way.fromArray(e.at).sub(row.root.position).applyQuaternion(row.root.quaternion.clone().invert()).divide(row.shell.scale).normalize();
          h.set(way.x, way.y, way.z, 0);
          blasts.burst(way.fromArray(e.at), look.blast * 0.5, [0.5, 0.8, 1.6]);
        } else if (e.type === 'hit') blasts.burst(way.fromArray(e.at), look.blast, e.kind === 'ion' ? [0.5, 0.8, 1.6] : null);
      }
      for (const row of drawn.values()) {
        if (!row.hits) continue;
        let live = false;
        for (const h of row.hits) {
          if (h.w < 0) continue;
          h.w += dt;
          if (h.w > 1.2) h.w = -1;
          else live = true;
        }
        row.shell.visible = live;
      }
      // every bolt of a kind, one draw
      for (const key of Object.keys(meshes)) counts[key] = 0;
      for (const b of battle.bolts) {
        const key = keyOf(b);
        const mesh = meshes[key];
        if (counts[key] >= mesh.instanceMatrix.count) continue;
        dummy.position.fromArray(b.at);
        dummy.lookAt(way.fromArray(b.velocity).add(dummy.position));
        dummy.updateMatrix();
        mesh.setMatrixAt(counts[key]++, dummy.matrix);
      }
      for (const [key, mesh] of Object.entries(meshes)) {
        mesh.count = counts[key];
        mesh.instanceMatrix.needsUpdate = true;
      }
      marks?.update(dt);
      // what is knocked out burns where it sits
      burn -= dt;
      if (watch && burn <= 0) {
        burn = FIRE_EVERY;
        const ship = watch.ship();
        for (const s of scarsOf(ship.systems, mountsOf(ship, fight.mounts))) {
          // (a mark is burnt in once, when it first shows: the plating keeps it)
          if (model && !scarred.has(`${s.id}:${s.kind}`) && scar(model, { kind: s.kind, at: [...s.at], size: s.size })) scarred.add(`${s.id}:${s.kind}`);
          if (s.kind === 'fire') blasts.burst(way.fromArray(fromShip(watch.pose, s.at)), Math.min(60, s.size * 0.5), [1.6, 0.7, 0.3]);
        }
      }
      blasts.update(dt, camera, height);
      blasts.glows(glows);
      camera.getWorldPosition(eye);
      const focal = height / (2 * Math.tan(T.MathUtils.degToRad(camera.fov / 2)));
      pool.set(choose([...boltLights(battle.bolts, 12, sides), ...glows.map((g) => ({ at: g.at, colour: g.colour, strength: g.strength * 40000, reach: g.size * 6 }))], pool.lights.length, { eye, focal }));
    },
    dispose() {
      dead = true;
      for (const mesh of Object.values(meshes)) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
        mesh.material.forEach((m) => m.dispose());
        mesh.dispose();
      }
      for (const row of drawn.values()) row.shell?.material.dispose();
      marks?.dispose();
      shellGeo.dispose();
      pool.dispose();
      blasts.dispose();
    },
  };
}
