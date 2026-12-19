// The look of a capital fight, moved out of ./fightDraw.js as it was (17 December, the boundary between the capital
// lane and the ships' detail and destruction lane: #3001 7797225944, standing by default in 7800096614). Everything
// a fight looks like is here: every bolt a lit volume (lib/three/bolts.js's), all of a kind and a side in one
// instanced draw; a pool of real lights handed each frame to the bolts and blasts that light most of the screen;
// hits as fireballs (lib/three/explosions.js) with their own light; a hit on a shield drawn on the shield's own
// shape; on the ship herself, a mark struck white-hot on the plating where it landed (lib/three/fx/hullScars.js),
// a fire on every system knocked out, each new mark burnt in by the hull lane's scar; a hull section's chain of
// blasts. ./fightDraw.js keeps the frame (the group the fight hangs in, the foes' models, the turrets) and hands
// each event to this file through one table keyed by its type (lib/capital/events.js's): EFFECTS. From its merge
// this file is the ships' detail and destruction lane's.
//
//   BOLT_LOOK, SIDE_COLOUR, ION_COLOUR, colourOf, sideOf, boltLights, shieldSize, FIRE_EVERY, SECTION_BLAST, POOL:
//     as they were in ./fightDraw.js (it re-exports them)
//   EFFECTS: { [event type]: (fx, e, row) → void }   what each event looks like (row: the foe's drawn row, or null)
//   createFightFx({ scene, fight, tier, hull, watch, model }) → fx
//     fx.shellFor(foe) → { shell, hits } | null   a capital's shield shell, for the frame to hang on the foe
//     fx.event(e, row)   the event drawn, through EFFECTS
//     fx.update(dt, { camera, height, drawn })   the chained blasts, the shells' hits fading, every bolt drawn, the
//       marks, the fires, the blasts and the light pool
//     fx.dispose()

import * as T from 'three';
import { chainOf } from '../../../lib/three/fx/blastChain';
import { boltGeometry, boltMaterials } from '../../../lib/three/bolts';
import { createExplosions } from '../../../lib/three/explosions';
import { createHitFx } from '../../../lib/three/fx/hitFx';
import { createHullScars, scarTexture } from '../../../lib/three/fx/hullScars';
import { createHurtSmoke } from '../../../lib/three/fx/hurtSmoke';
import { choose, createLightPool } from '../../../lib/three/light/lightPool';
import { scarsOf } from '../../../lib/capital/systems';
import { scar } from '../../../lib/three/hullSurface';
import { mountsOf } from './damageRules';
import { MOUTH } from './sortieRules';
import { fromShip } from './space';

// A bolt is coloured by whose it is, as the films': Imperial fire green, Rebel and Separatist fire red,
// Republic fire blue (a foe's own side, where the galaxy names it: bolt.side), and ion fire
// blue-white whoever's (the owner, 2026-12-15: "make sure the actual bullets and stuff are correct").
export const SIDE_COLOUR = Object.freeze({ empire: Object.freeze([0.35, 6.5, 0.55]), rebel: Object.freeze([6.5, 0.4, 0.3]), republic: Object.freeze([0.45, 1.5, 6.5]), separatist: Object.freeze([6.5, 0.4, 0.3]) });
export const ION_COLOUR = Object.freeze([1.6, 3.4, 6.5]);
export const TORPEDO_COLOUR = Object.freeze([2.8, 4.2, 6.5]);
export const BOLT_LOOK = Object.freeze({
  heavy: Object.freeze({ radius: 1.5, length: 70, max: 192, candela: 90000, reach: 320, blast: 34 }),
  defence: Object.freeze({ radius: 0.45, length: 22, max: 384, candela: 9000, reach: 90, blast: 7 }),
  ion: Object.freeze({ radius: 2.2, length: 46, max: 96, candela: 70000, reach: 300, blast: 42 }),
  // a fighter's own guns and proton torpedoes
  fighter: Object.freeze({ radius: 0.3, length: 14, max: 192, candela: 4000, reach: 60, blast: 5 }),
  torpedo: Object.freeze({ radius: 1.1, length: 24, max: 64, candela: 48000, reach: 240, blast: 48 }),
});
// whose a bolt is: the ship's own, her squadron's and the flown fighter's are hers; the enemy's are the other side's
export const sideOf = (bolt, { own = 'empire', enemy = 'rebel' } = {}) => (bolt.by === 'ship' || bolt.by === 'strike' || bolt.by === 'fighter' ? own : (bolt.side ?? enemy));
export const colourOf = (kind, side) => (kind === 'ion' ? ION_COLOUR : kind === 'torpedo' ? TORPEDO_COLOUR : SIDE_COLOUR[side] ?? SIDE_COLOUR.empire);
export const FIRE_EVERY = 0.7;
// a hull section's blast: the size of each burst its chain walks along it (metres, before the chain's own spread)
export const SECTION_BLAST = 70;
export const POOL = Object.freeze({ low: 4, mid: 6, high: 8, ultra: 10 });

export function boltLights(bolts, cap = 12, sides = undefined, now = null) {
  const out = [];
  const seen = { heavy: 0, defence: 0, ion: 0, fighter: 0, torpedo: 0 };
  for (let i = bolts.length - 1; i >= 0; i--) {
    const b = bolts[i];
    const look = BOLT_LOOK[b.kind];
    if (!look) continue;
    if (seen[b.kind]++ >= cap) continue;
    const fresh = now != null && b.born != null && now - b.born >= 0 && now - b.born <= 0.18;
    out.push({
      at: { x: b.at[0], y: b.at[1], z: b.at[2] },
      colour: colourOf(b.kind, sideOf(b, sides)).map((c) => c / 6.5),
      strength: look.candela * (fresh ? 1.8 : 1),
      reach: look.reach * (fresh ? 1.2 : 1),
    });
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

const SHIELD_COLOUR = [0.5, 0.8, 1.6];
const invQ = new T.Quaternion();
const blastPos = new T.Vector3();
const normVec = new T.Vector3();
const flashColor = new T.Color();
const beamFrom = new T.Vector3();
const beamTo = new T.Vector3();
const beamMid = new T.Vector3();
const beamDir = new T.Vector3();
const UP_Y = new T.Vector3(0, 1, 0);
const smokeBox = new T.Vector3();

function makeMuzzleTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext?.('2d');
  if (!g) return null;
  const rad = g.createRadialGradient(32, 32, 1, 32, 32, 32);
  rad.addColorStop(0, 'rgba(255,255,255,1)');
  rad.addColorStop(0.28, 'rgba(255,255,255,0.85)');
  rad.addColorStop(0.65, 'rgba(255,255,255,0.22)');
  rad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = rad;
  g.fillRect(0, 0, 64, 64);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function makeTractorRig(scene) {
  const group = new T.Group();
  group.name = 'capital-tractor-beam';
  group.visible = false;
  // Open-ended tapered cone (32 radial segs, smooth) along +Y from −0.5 to +0.5
  const coneGeo = new T.CylinderGeometry(0.18, 1.0, 1, 32, 1, true);
  const coneMat = new T.MeshBasicMaterial({
    color: new T.Color(0.32, 0.78, 1.35),
    transparent: true,
    opacity: 0.24,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
    toneMapped: false,
  });
  const cone = new T.Mesh(coneGeo, coneMat);
  group.add(cone);

  const ringGeo = new T.TorusGeometry(1, 0.045, 16, 32);
  const ringMat = new T.MeshBasicMaterial({
    color: new T.Color(0.6, 1.2, 2.0),
    transparent: true,
    opacity: 0.55,
    blending: T.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const rings = [0, 1, 2].map(() => {
    const r = new T.Mesh(ringGeo, ringMat);
    r.rotation.x = Math.PI / 2;
    group.add(r);
    return r;
  });

  const light = new T.PointLight(0x55bbff, 0, 900, 2);
  light.name = 'Tractor emitter glow';
  light.userData.fixture = 'tractor-beam';
  light.castShadow = false;
  group.add(light);

  scene.add(group);
  return {
    group,
    cone,
    coneMat,
    ringMat,
    rings,
    light,
    dispose() {
      group.removeFromParent();
      coneGeo.dispose();
      coneMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      light.dispose?.();
    },
  };
}

// what each event looks like, keyed by its type (lib/capital/events.js's table)
export const EFFECTS = Object.freeze({
  // a hit on one of its guns: on the shield while that stands, on the gun itself after, and a larger burst as it goes
  part: (fx, e) => {
    const look = BOLT_LOOK[e.kind] ?? BOLT_LOOK.heavy;
    fx.way.fromArray(e.at);
    fx.blasts.burst(fx.way, look.blast * (e.out ? 2.2 : e.shield ? 0.5 : 1), e.shield ? SHIELD_COLOUR : null);
    fx.hitFx?.strike({ point: fx.way, normal: normVec.set(0, 1, 0), size: look.blast * 0.45, colour: e.shield ? SHIELD_COLOUR : null, shield: Boolean(e.shield) });
  },
  struck: (fx, e) => {
    const look = BOLT_LOOK[e.kind] ?? BOLT_LOOK.heavy;
    if (fx.marks) {
      // on the plating where it landed, facing out from the ship's middle
      fx.at.fromArray(e.local);
      fx.out.copy(fx.at).sub(fx.way.set(0, 40, 200)).normalize();
      fx.marks.add(fx.hull, fx.at, fx.out, { size: look.blast * (e.shield ? 3 : 1.6), life: e.shield ? 1.2 : 5, shield: e.shield });
    }
    fx.way.fromArray(e.at);
    fx.blasts.burst(fx.way, look.blast * (e.shield ? 0.4 : 1), e.shield ? SHIELD_COLOUR : null);
    const n = e.normal ? normVec.fromArray(e.normal) : normVec.set(0, 1, 0);
    fx.hitFx?.strike({ point: fx.way, normal: n, size: look.blast * 0.5, colour: e.shield ? SHIELD_COLOUR : null, shield: Boolean(e.shield) });
  },
  // a hull section going: the damage lane's chain of blasts walked along it (lib/three/fx/blastChain.js)
  'section-break': (fx, e) => {
    for (const b of chainOf(e.at, { seed: fx.chains.length + 1, size: 1 })) fx.chained.push({ at: b.at, t: fx.clock + b.t, size: SECTION_BLAST * b.size });
    fx.chains.push(e.id);
  },
  // on the flown fighter: a small burst where it was met
  'fighter-hit': (fx, e) => {
    const look = BOLT_LOOK[e.kind] ?? BOLT_LOOK.fighter;
    fx.way.fromArray(e.at);
    fx.blasts.burst(fx.way, look.blast * 0.5, null);
    fx.hitFx?.strike({ point: fx.way, normal: normVec.set(0, 1, 0), size: look.blast * 0.6, shield: false });
  },
  kill: (fx, e) => {
    if (e.foe) fx.blasts.burst(fx.way.fromArray(e.foe.at), (e.foe.metres ?? 20) * 0.9, null);
  },
  hit: (fx, e, row) => {
    if (!e.foe) return;
    const look = BOLT_LOOK[e.kind] ?? BOLT_LOOK.heavy;
    const n = e.normal ? normVec.fromArray(e.normal) : normVec.set(0, 1, 0);
    if (e.shield && row?.hits) {
      // on the shield's own shape: the way from the ship's middle to where the bolt met it
      const h = row.hits[row.slot = (row.slot + 1) % 4];
      fx.way.fromArray(e.at).sub(row.root.position).applyQuaternion(invQ.copy(row.root.quaternion).invert()).divide(row.shell.scale).normalize();
      h.set(fx.way.x, fx.way.y, fx.way.z, 0);
      fx.way.fromArray(e.at);
      fx.blasts.burst(fx.way, look.blast * 0.5, SHIELD_COLOUR);
      fx.hitFx?.strike({ point: fx.way, normal: n, size: look.blast * 0.45, colour: SHIELD_COLOUR, shield: true });
    } else {
      fx.way.fromArray(e.at);
      fx.blasts.burst(fx.way, look.blast, e.kind === 'ion' ? SHIELD_COLOUR : null);
      fx.hitFx?.strike({ point: fx.way, normal: n, size: look.blast * 0.45, colour: e.kind === 'ion' ? SHIELD_COLOUR : null, shield: false });
    }
  },
  'attack-begin': (fx, e) => {
    if (!e.attack) return;
    fx.activeAttacks.set(e.attack, { target: e.target ?? null, started: fx.clock, ends: e.ends ?? fx.clock + 10 });
    if (fx.watch) {
      if (e.attack === 'ionBarrage') {
        fx.way.fromArray(fromShip(fx.watch.pose, [0, 80, -280]));
        fx.blasts.burst(fx.way, 75, SHIELD_COLOUR);
      } else if (e.attack === 'orbitalStrike') {
        fx.way.fromArray(fromShip(fx.watch.pose, [MOUTH.at[0], MOUTH.at[1] - 25, MOUTH.at[2]]));
        fx.blasts.burst(fx.way, 95, [0.45, 2.2, 0.55]);
      }
    }
  },
  'attack-end': (fx, e) => {
    if (e.attack) fx.activeAttacks.delete(e.attack);
  },
});

export function createFightFx({ scene, fight, tier = 'high', hull = null, watch = null, model = null }) {
  const { battle } = fight;
  const meshes = {};
  const counts = {};
  const prevCounts = {};
  const dummy = new T.Object3D();
  // one instanced draw a kind and a side (ion bolts and proton torpedoes are one colour, so one draw)
  const sides = { own: fight.side ?? 'empire', enemy: fight.enemy ?? 'rebel' };
  const singleDraw = (kind) => kind === 'ion' || kind === 'torpedo';
  const keyOf = (b) => (singleDraw(b.kind) ? b.kind : `${b.kind}:${sideOf(b, sides)}`);
  for (const [kind, look] of Object.entries(BOLT_LOOK)) {
    for (const side of singleDraw(kind) ? [null] : Object.keys(SIDE_COLOUR)) {
      const mesh = new T.InstancedMesh(boltGeometry(look.radius, look.length), boltMaterials(new T.Color(...colourOf(kind, side))), look.max);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.renderOrder = 4;
      scene.add(mesh);
      const key = side ? `${kind}:${side}` : kind;
      meshes[key] = mesh;
      prevCounts[key] = 0;
    }
  }
  // Pooled additive muzzle flash quads (no custom GLSL) for bolts within 0.14 s of firing.
  const MAX_FLASHES = 64;
  const muzzleGeo = new T.PlaneGeometry(1, 1);
  const muzzleTex = makeMuzzleTexture();
  const muzzleMat = new T.MeshBasicMaterial({
    map: muzzleTex,
    color: 0xffffff,
    transparent: true,
    opacity: 0.92,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
    toneMapped: false,
  });
  const muzzleMesh = new T.InstancedMesh(muzzleGeo, muzzleMat, MAX_FLASHES);
  muzzleMesh.name = 'capital-muzzle-flashes';
  muzzleMesh.count = 0;
  muzzleMesh.frustumCulled = false;
  muzzleMesh.renderOrder = 6;
  muzzleMesh.setColorAt(0, flashColor.setRGB(1, 1, 1));
  if (muzzleMesh.instanceColor) muzzleMesh.instanceColor.needsUpdate = true;
  scene.add(muzzleMesh);
  let prevFlashes = 0;

  const pool = createLightPool(scene, POOL[tier] ?? 8);
  const blasts = createExplosions({ parent: scene, small: tier === 'low', pool: tier === 'low' ? 6 : 10 });
  const hitFx = scene?.worldToLocal ? createHitFx(scene, { level: tier }) : null;
  const hurtSmoke = scene?.worldToLocal && tier !== 'low' ? createHurtSmoke(scene, { level: tier }) : null;
  const tractorRig = makeTractorRig(scene);
  const shellGeo = new T.SphereGeometry(1, 48, 32);
  const marks = hull ? createHullScars({ texture: scarTexture(), max: tier === 'low' ? 16 : 28, scorch: true }) : null;
  const scarred = new Set();
  const glows = [];
  const eye = new T.Vector3();
  const activeAttacks = new Map();
  let burn = 0;
  const fx = {
    blasts, marks, hull, hitFx, hurtSmoke, watch, activeAttacks,
    // a broken section's blasts still to come, each at its own moment of the draw's clock
    chained: [],
    chains: [],
    clock: 0,
    way: new T.Vector3(),
    at: new T.Vector3(),
    out: new T.Vector3(),
    forgetSmoke(id) {
      hurtSmoke?.forget(id);
    },
    shellFor(foe) {
      if (foe.small) return null;
      const hits = [0, 1, 2, 3].map(() => new T.Vector4(0, 1, 0, -1));
      const shell = new T.Mesh(shellGeo, new T.ShaderMaterial({ uniforms: { uHits: { value: hits } }, vertexShader: SHELL_VERT, fragmentShader: SHELL_FRAG, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }));
      shell.scale.fromArray(shieldSize(foe.metres ?? foe.radius * 3));
      shell.renderOrder = 5;
      shell.visible = false;
      return { shell, hits };
    },
    event(e, row) {
      EFFECTS[e.type]?.(fx, e, row);
    },
    // the chained blasts due by now, before the frame is drawn
    chain(dt) {
      fx.clock += Math.max(0, dt);
      for (let i = fx.chained.length - 1; i >= 0; i--) {
        if (fx.chained[i].t > fx.clock) continue;
        blasts.burst(blastPos.fromArray(fx.chained[i].at), fx.chained[i].size, null);
        fx.chained.splice(i, 1);
      }
    },
    update(dt, { camera, height = 720, drawn, dying = [] }) {
      const way = fx.way;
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
      // every bolt of a kind, one draw; plus fresh muzzle flashes at b.muzzle
      for (const key of Object.keys(meshes)) counts[key] = 0;
      let flashCount = 0;
      for (const b of battle.bolts) {
        const key = keyOf(b);
        const mesh = meshes[key];
        if (!mesh || counts[key] >= mesh.instanceMatrix.count) continue;
        dummy.position.fromArray(b.at);
        dummy.lookAt(way.fromArray(b.velocity).add(dummy.position));
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        mesh.setMatrixAt(counts[key]++, dummy.matrix);

        if (b.born != null && b.muzzle && flashCount < MAX_FLASHES) {
          const age = battle.time - b.born;
          if (age >= 0 && age <= 0.14) {
            const look = BOLT_LOOK[b.kind] ?? BOLT_LOOK.heavy;
            const k = 1 - age / 0.14;
            const sz = Math.max(6, look.radius * 12) * (0.45 + 0.85 * k);
            dummy.position.fromArray(b.muzzle);
            dummy.quaternion.copy(camera.quaternion);
            dummy.scale.setScalar(sz);
            dummy.updateMatrix();
            muzzleMesh.setMatrixAt(flashCount, dummy.matrix);
            const col = colourOf(b.kind, sideOf(b, sides));
            flashColor.setRGB(col[0] * 0.45 * k, col[1] * 0.45 * k, col[2] * 0.45 * k);
            muzzleMesh.setColorAt(flashCount, flashColor);
            flashCount++;
          }
        }
      }
      for (const [key, mesh] of Object.entries(meshes)) {
        const next = counts[key];
        mesh.count = next;
        if (next > 0 || prevCounts[key] > 0) mesh.instanceMatrix.needsUpdate = true;
        prevCounts[key] = next;
      }
      muzzleMesh.count = flashCount;
      muzzleMesh.visible = flashCount > 0;
      if (flashCount > 0 || prevFlashes > 0) {
        muzzleMesh.instanceMatrix.needsUpdate = true;
        if (muzzleMesh.instanceColor) muzzleMesh.instanceColor.needsUpdate = true;
      }
      prevFlashes = flashCount;

      // Tractor beam volumetric cone + converging rings when tractor heavy attack is active.
      const tractor = activeAttacks.get('tractor');
      const heldFoe = tractor ? battle.foes.find((f) => f.id === tractor.target || f.held) : battle.foes.find((f) => f.held);
      if (watch && heldFoe) {
        beamFrom.fromArray(fromShip(watch.pose, [0, -45, -330]));
        beamTo.fromArray(heldFoe.at);
        beamDir.subVectors(beamTo, beamFrom);
        const dist = beamDir.length();
        if (dist > 20) {
          tractorRig.group.visible = true;
          beamMid.addVectors(beamFrom, beamTo).multiplyScalar(0.5);
          tractorRig.group.position.copy(beamMid);
          tractorRig.group.quaternion.setFromUnitVectors(UP_Y, beamDir.multiplyScalar(1 / dist));
          const farR = Math.max(45, (heldFoe.metres ?? heldFoe.radius * 3) * 0.24);
          tractorRig.cone.scale.set(farR, dist, farR);
          const pulse = 0.8 + 0.2 * Math.sin(fx.clock * 7.5);
          tractorRig.coneMat.opacity = 0.22 * pulse;
          tractorRig.ringMat.opacity = 0.52 * pulse;
          for (let i = 0; i < tractorRig.rings.length; i++) {
            // Rings travel from target back toward the Star Destroyer emitter.
            const u = ((fx.clock * 0.55 + i / tractorRig.rings.length) % 1);
            const y = (0.5 - u) * dist;
            const r = farR * (0.2 + 0.8 * (1 - u));
            tractorRig.rings[i].position.set(0, y, 0);
            tractorRig.rings[i].scale.setScalar(r);
          }
          tractorRig.light.position.set(0, -dist * 0.45, 0);
          tractorRig.light.intensity = 180000 * pulse;
        } else {
          tractorRig.group.visible = false;
        }
      } else {
        tractorRig.group.visible = false;
        tractorRig.light.intensity = 0;
      }

      // Damaged (< 55% hull) and dying capitals trail dark burning smoke plumes.
      if (hurtSmoke) {
        for (const row of drawn.values()) {
          const f = row.foe;
          if (!f || f.small || !(f.hullMax > 0)) continue;
          const share = f.hull / f.hullMax;
          if (share >= 0.55) continue;
          const m = f.metres ?? f.radius * 3;
          smokeBox.set(m * 0.3, m * 0.2, m);
          hurtSmoke.feed(f.id, row.root, smokeBox, { hull: true, engines: Math.max(0.05, share) }, dt, { seed: Math.round(m) });
        }
        for (const d of dying) {
          smokeBox.set(d.metres * 0.3, d.metres * 0.2, d.metres);
          hurtSmoke.feed(d.id, d.root, smokeBox, { hull: true, engines: 0.05 }, dt, { seed: Math.round(d.metres) });
        }
        hurtSmoke.step(dt, camera);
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
      hitFx?.update(dt, camera);
      blasts.update(dt);
      blasts.glows(glows);
      if (hitFx) hitFx.glows(glows);
      camera.getWorldPosition(eye);
      const focal = height / (2 * Math.tan(T.MathUtils.degToRad(camera.fov / 2)));
      pool.set(choose([...boltLights(battle.bolts, 12, sides, battle.time), ...glows.map((g) => ({ at: g.at, colour: g.colour, strength: g.strength * 40000, reach: g.size ? g.size * 6 : (g.reach ?? 200) }))], pool.lights.length, { eye, focal }));
    },
    dispose(drawn) {
      for (const mesh of Object.values(meshes)) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
        mesh.material.forEach((m) => m.dispose());
        mesh.dispose();
      }
      muzzleMesh.removeFromParent();
      muzzleGeo.dispose();
      muzzleMat.dispose();
      muzzleTex?.dispose();
      muzzleMesh.dispose();
      tractorRig.dispose();
      hitFx?.dispose();
      hurtSmoke?.dispose();
      for (const row of drawn?.values() ?? []) row.shell?.material.dispose();
      marks?.dispose();
      shellGeo.dispose();
      pool.dispose();
      blasts.dispose();
    },
  };
  return fx;
}
