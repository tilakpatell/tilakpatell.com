// The things a station's step is worked with (./tools.js says which), out on
// its worktop in front of the work as a counter-service cooking game sets
// them to hand, to be dragged with the pointer or a finger: the batter's
// ladle stood in its bucket, a side's ladle in its pot, the decoction's jug
// and the milk pan, a spoon in a katori of sugar or masala, the knife, a
// raw vada on its plate, a plate, a leaf and a tumbler, the dosa folded
// each way, the ready tray and the pass's tray with a dish on it. Drag a
// pourer over the work and it tips and pours for as long as it's there
// (./run.js sends the step 'hold-start' and 'hold-end'); drag anything else
// over it and let go, and the step takes it ('tap'); let go anywhere else
// and it goes back. A dish done is dragged the other way: off the work onto
// the ready tray ('next'). Each takes its step's key too.
//
// createWorktop(food) → { show(at | null), update(dt, t), pick(ray) → id | null,
//   lift(id | null), hold(id) → bool, carry(ray) → over the work?, drop(ray)
//   → { value } (let go over the work: what the step takes) or null,
//   holding (the id in hand, or null), pour (whether what's in hand pours), dispose() }
//   at: { kind, step, dish, anchor (the station's worktop), controls, spot:
//   { x, y, z, r } (where it goes or pours, in the anchor's frame: ./closeups.js spot()) }

import * as THREE from 'three';
import { ladleMesh, latheOf } from './closefx';
import { makeDosa } from './dosasheet';
import { metal } from './foodkit';
import { SIDES } from './menu';
import { piece } from './pieces';
import { STATIONS } from './plan';
import { toolsFor } from './tools';

const NEAR = 0.42; // metres out from the work's middle toward the cook, where the things stand
const LEFT = 0.08; // to the cook's left, clear of the HUD's tickets down the right
const GAP = 0.17; // between things in the row
const CARRY = 0.12; // how high what's carried goes over the worktop
const OVER = 0.08; // a pourer over the spot: how high over what it fills
const BASE_SCALE = { plate: 0.45, leaf: 0.28, tumbler: 0.9 }; // (each small enough to sit in the row, big enough to know)
const TRAY_SCALE = 0.5; // (a dish on a tray: half its size, to sit on it)
const BATTER = 0xf1e4c2;
const DECOCTION = 0x2a1406;
const MILK = 0xf7f2e6;
// what's in a ladle or a pot, by look
const colourOf = (look) => {
  if (look.startsWith('ladle:')) return SIDES[look.slice(6)]?.colour ?? 0xd8c8a0;
  return { batter: BATTER, decoction: DECOCTION, milk: MILK, sugar: 0xffffff, masala: 0x9a5a22 }[look] ?? BATTER;
};

export function createWorktop(food) {
  const kit = food.kit;
  const root = new THREE.Group();
  let own = []; // (geometry and materials made for a step's things, freed when they go)
  const mine = (x) => (own.push(x), x);
  const liquid = (c) => mine(new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.25, clearcoat: 0.7 }));
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const streamMat = new THREE.MeshPhysicalMaterial({ color: BATTER, roughness: 0.25, clearcoat: 0.7 });
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.006, 1, 10, 1, true), streamMat);
  stream.visible = false;
  root.add(stream);
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const v = new THREE.Vector3();
  let key = null;
  let at = null;
  let items = [];
  let pours = false;
  let lifted = null;
  let held = null; // { item, over }
  let disposeOwn = [];

  // a pot or bucket with what's in it, its top at h, for a ladle to stand in
  const pot = (r, h, c) => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      mine(
        latheOf([
          [0, 0],
          [r * 0.9, 0],
          [r, h * 0.12],
          [r, h],
          [r * 1.06, h + 0.004],
          [r * 0.96, h + 0.006],
          [r * 0.92, h * 0.15],
          [0, h * 0.15],
        ]),
      ),
      metal(kit, 'steel'),
    );
    body.castShadow = body.receiveShadow = true;
    const top = new THREE.Mesh(mine(new THREE.CircleGeometry(r * 0.93, 32).rotateX(-Math.PI / 2)), liquid(c));
    top.position.y = h * 0.8;
    g.add(body, top);
    return g;
  };
  // a ladle with some in its bowl
  const ladleWith = (c, k = 1) => {
    const l = ladleMesh(kit);
    l.scale.setScalar(k);
    l.rotation.order = 'YXZ';
    const scoop = new THREE.Mesh(mine(new THREE.SphereGeometry(0.03, 20, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.25, 1)), liquid(c));
    scoop.position.y = -0.006;
    l.add(scoop);
    return l;
  };
  // a jug with a lip, or the milk pan with its handle
  const jug = (c, pan) => {
    const g = new THREE.Group();
    const r = pan ? 0.06 : 0.04;
    const h = pan ? 0.06 : 0.1;
    g.add(pot(r, h, c));
    if (pan) {
      const handle = new THREE.Mesh(mine(new THREE.BoxGeometry(0.14, 0.008, 0.02).translate(r + 0.07, h * 0.8, 0)), metal(kit, 'steel'));
      g.add(handle);
    } else {
      const lip = new THREE.Mesh(mine(new THREE.ConeGeometry(0.014, 0.03, 12, 1, true).rotateZ(Math.PI / 2 + 0.5)), metal(kit, 'steel'));
      lip.position.set(-r - 0.006, h - 0.004, 0);
      g.add(lip);
    }
    return g;
  };
  const knife = () => {
    const g = new THREE.Group();
    const blade = new THREE.Mesh(mine(new THREE.BoxGeometry(0.12, 0.022, 0.002).translate(-0.06, 0, 0)), metal(kit, 'steel'));
    const handle = new THREE.Mesh(mine(new THREE.BoxGeometry(0.08, 0.018, 0.012).translate(0.04, 0, 0)), mine(new THREE.MeshStandardMaterial({ color: 0x5a3418, roughness: 0.7 })));
    g.add(blade, handle);
    g.rotation.x = -Math.PI / 2; // (lying flat)
    g.position.y = 0.006;
    const flat = new THREE.Group();
    flat.add(g);
    return flat;
  };

  // one thing to drag: its home (what stays: the pot, the plate) and what's carried
  function make(it) {
    const { look } = it;
    const home = new THREE.Group();
    let carried;
    let tip = 0; // (how far it tips to pour)
    let off = false; // (taken off the work, to its home: the ready tray's dish)
    if (look === 'batter' || look.startsWith('ladle:')) {
      home.add(pot(0.07, 0.09, colourOf(look)));
      carried = ladleWith(colourOf(look));
      carried.position.set(0, 0.08, 0);
      carried.rotation.z = 0.2;
      tip = 1.6;
    } else if (look === 'decoction' || look === 'milk') {
      carried = jug(look === 'milk' ? MILK : DECOCTION, look === 'milk');
      tip = 1.2;
    } else if (look === 'sugar' || look === 'masala') {
      home.add(pot(0.045, 0.04, colourOf(look)));
      carried = ladleWith(colourOf(look), 0.55);
      carried.position.set(0, 0.04, 0);
      carried.rotation.z = 0.3;
      tip = 1.4;
    } else if (look === 'knife') {
      carried = knife();
    } else if (look.startsWith('raw:') || look === 'appadam') {
      const plate = new THREE.Mesh(mine(new THREE.CylinderGeometry(0.06, 0.055, 0.006, 32)), metal(kit, 'steel'));
      plate.position.y = 0.003;
      home.add(plate);
      const p = piece(kit, look === 'appadam' ? 'appadam' : look.slice(4), { live: true, seed: 3, brown: [0, 0] });
      disposeOwn.push(() => p.dispose?.());
      carried = new THREE.Group();
      carried.add(p.group);
      carried.position.y = 0.006;
    } else if (look.startsWith('base:')) {
      carried = food.serve(look.slice(5));
      carried.scale.setScalar(BASE_SCALE[look.slice(5)] ?? 0.4);
      disposeOwn.push(() => food.release(carried));
    } else if (look.startsWith('tray:') || look.startsWith('food:')) {
      // a steel tray: the ready tray (a dish done is dragged off the work onto
      // it), or the pass's with the dish on it (dragged onto the plate)
      const tray = new THREE.Mesh(mine(new THREE.BoxGeometry(0.16, 0.008, 0.12)), metal(kit, 'steel'));
      tray.position.y = 0.004;
      tray.receiveShadow = true;
      home.add(tray);
      const d = food.dish(look.slice(5));
      disposeOwn.push(() => food.release?.(d));
      d.scale.setScalar(TRAY_SCALE);
      carried = new THREE.Group();
      carried.add(d);
      carried.position.y = 0.009;
      off = look.startsWith('tray:');
    } else {
      const d = makeDosa(kit, { R: 0.075, fold: look.slice(5), p: 1, brown: 0.55 });
      disposeOwn.push(() => d.dispose?.());
      carried = new THREE.Group();
      carried.add(d.group);
    }
    carried.traverse((m) => m.isMesh && (m.castShadow = true));
    // (a box round it, so a small thing is easy to take)
    // (a box round it, so a small thing is easy to take; for a dish done, round the work itself)
    const hit = new THREE.Mesh(mine(off ? new THREE.BoxGeometry(0.26, 0.12, 0.26).translate(0, 0.06, 0) : new THREE.BoxGeometry(0.13, 0.12, 0.13).translate(0, 0.06, 0)), hitMat);
    hit.userData.tool = it.id;
    const group = new THREE.Group();
    group.add(home, carried, hit);
    if (off) carried.visible = false;
    return { ...it, group, home, carried, hit, off, rest: carried.position.clone(), restRot: carried.rotation.clone(), restScale: carried.scale.x, tip, tipped: 0, up: 0 };
  }

  const clear = () => {
    held = null;
    stream.visible = false;
    for (const i of items) i.group.removeFromParent();
    for (const f of disposeOwn) f();
    disposeOwn = [];
    for (const x of own) x.dispose();
    own = [];
    items = [];
  };

  const api = {
    group: root,
    get holding() {
      return held?.item.id ?? null;
    },
    get pour() {
      return pours;
    },
    show(next) {
      at = next;
      const t = next ? toolsFor(next.controls, next) : null;
      if (!t) {
        if (key) {
          clear();
          root.removeFromParent();
          key = null;
        }
        return;
      }
      const k = `${next.kind}:${next.step}:${t.items.map((i) => i.look).join(',')}`;
      if (k !== key) {
        clear();
        key = k;
        pours = t.pour;
        const s = STATIONS[next.kind];
        // toward the cook (u) and to their right (l), from the work's middle, as ./bins.js
        const cx = (s.box[0] + s.box[1]) / 2;
        const cz = (s.box[2] + s.box[3]) / 2;
        const u = new THREE.Vector2(s.stand[0] - cx, s.stand[1] - cz).normalize();
        const l = new THREE.Vector2(u.y, -u.x);
        const yaw = Math.atan2(-l.y, l.x);
        t.items.forEach((it, i) => {
          const m = make(it);
          const side = (i - (t.items.length - 1) / 2) * GAP - LEFT;
          m.group.position.set(u.x * NEAR + l.x * side, 0, u.y * NEAR + l.y * side);
          m.group.rotation.y = yaw;
          root.add(m.group);
          items.push(m);
        });
      }
      if (root.parent !== next.anchor) next.anchor.add(root);
    },
    lift(id) {
      lifted = id;
    },
    pick(ray) {
      if (!items.length || !root.parent) return null;
      for (const h of ray.intersectObject(root, true)) if (h.object.userData.tool) return h.object.userData.tool;
      return null;
    },
    hold(id) {
      const item = items.find((i) => i.id === id);
      if (!item) return false;
      held = { item, over: false };
      return true;
    },
    // where the pointer's ray meets the carrying height: there it goes, and whether it's over the work
    carry(ray) {
      if (!held || !root.parent || !at?.spot) return false;
      root.parent.getWorldPosition(v);
      plane.constant = -(v.y + CARRY);
      if (!ray.ray.intersectPlane(plane, v)) return held.over;
      root.parent.worldToLocal(v);
      const g = held.item.group;
      const { spot } = at;
      if (held.item.off) {
        // (a dish done: over its tray, it settles onto it)
        held.over = Math.hypot(v.x - g.position.x, v.z - g.position.z) < 0.11;
        held.at = held.over ? new THREE.Vector3(g.position.x, 0.03, g.position.z) : new THREE.Vector3(v.x, CARRY, v.z);
      } else {
        held.over = Math.hypot(v.x - spot.x, v.z - spot.z) < spot.r;
        held.at = held.over && pours ? new THREE.Vector3(spot.x, spot.y + OVER, spot.z) : new THREE.Vector3(v.x, CARRY, v.z);
      }
      // (in the thing's own frame: its group stands at home)
      held.at.sub(g.position).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -g.rotation.y);
      return held.over;
    },
    drop(ray) {
      if (!held) return null;
      const over = ray ? api.carry(ray) : held.over;
      const { item } = held;
      held = null;
      return over ? { value: item.value } : null;
    },
    update(dt, t) {
      const k = (n) => 1 - Math.exp(-dt * n);
      stream.visible = false;
      for (const i of items) {
        const c = i.carried;
        const inHand = held?.item === i && held.at;
        if (i.off) {
          // (the dish done is on the work, under the hit box, until it's taken; only then is it seen in hand)
          c.visible = Boolean(inHand);
          if (at?.spot) {
            v.set(at.spot.x, at.spot.y, at.spot.z).sub(i.group.position).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -i.group.rotation.y);
            i.hit.position.copy(v);
            if (!inHand) c.position.set(v.x, v.y + 0.01, v.z);
          }
        }
        i.up += ((i.id === lifted && !held ? 1 : 0) - i.up) * k(12);
        if (inHand) {
          c.position.lerp(held.at, k(18));
          const s = i.restScale * (held.over && !pours ? 1.25 : 1.1);
          c.scale.setScalar(c.scale.x + (s - c.scale.x) * k(12));
        } else if (!i.off) {
          v.copy(i.rest);
          v.y += i.up * 0.012;
          c.position.lerp(v, k(10));
          c.scale.setScalar(c.scale.x + (i.restScale - c.scale.x) * k(10));
        }
        // a pourer tips over the work while it's there, and a stream falls from it
        const pouring = inHand && pours && held.over;
        i.tipped += ((pouring ? 1 : 0) - i.tipped) * k(10);
        c.rotation.set(i.restRot.x - i.tip * i.tipped * (i.look === 'decoction' || i.look === 'milk' ? 0 : 1), i.restRot.y, i.restRot.z + (i.look === 'decoction' || i.look === 'milk' ? i.tip * i.tipped : 0));
        if (pouring && i.tip > 0 && i.tipped > 0.6 && at?.spot) {
          c.getWorldPosition(v);
          root.worldToLocal(v);
          const top = v.y - 0.01;
          const foot = at.spot.y;
          stream.visible = top > foot;
          streamMat.color.setHex(colourOf(i.look));
          stream.position.set(v.x, (top + foot) / 2, v.z);
          stream.scale.set(1 + Math.sin(t * 30) * 0.08, Math.max(0.01, top - foot), 1);
        }
      }
    },
    dispose() {
      clear();
      root.removeFromParent();
      stream.geometry.dispose();
      streamMat.dispose();
      hitMat.dispose();
    },
  };
  return api;
}

