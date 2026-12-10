// A station's things, out on its worktop in 3D all the time (seen from
// across the kitchen, worked with your hands when you're at it): each
// batter's bucket with its ladle, the ladle's back to spread with, the oil,
// the turner, the stove's ladle and dough, the lids, the raw
// pieces for the fryer, the coffee's jugs, the sugar and the davara, and at
// the plating table the plates, leaves and tumblers, each side's pot with
// its ladle, what you carried over, and the bell. ./stations say which
// (tools(); the bins' pans are ./bins.js's), ./spots.js where.
//
// Picked up, a thing follows the pointer over the worktop: a pourer tips
// and pours while it's over where it pours; anything else is let go over
// where it acts. The caller (./worksets.js) says where those are (hold's
// targets) and acts on what's done.
//
// createWorktop(food, kind) → { group, show({ anchor, tools, view, asOf }),
//   update(dt, t), pick(ray) → tool id | null, lift(id | null), hold(id,
//   targets) → the tool or null, carry(ray) → { x, z, over } (the point
//   over the worktop, and the target it's over, or -1), point(ray, y) →
//   { x, z } (where the pointer is on a level y over it, nothing held), drop() → { tool,
//   over } | null, holding (the tool in hand, or null), dispose() }
//   asOf: what the work is most like (a dish id), for the take's food.

import * as THREE from 'three';
import { LADLE, ladleMesh, latheOf } from './closefx';
import { woodTray } from './trays';
import { paintTag, tagCanvas } from './hud/foodtag';
import { metal } from './foodkit';
import { DISHES, SIDES } from './menu';
import { piece } from './pieces';
import { BASES, BELL, at, counterAt, frameOf, lieOf, sideAt, sideOf, toolRows } from './spots';
import { INGREDIENTS } from './stations/stove';

const CARRY = 0.12; // how high what's carried goes over the worktop
const OVER = 0.08; // a pourer over where it pours: how high over it
const BASE_SCALE = { plate: 0.45, leaf: 0.28, tumbler: 0.9 };
const MINI = 0.5; // a dish on a tray: half its size
const MAT = 0.008; // (the shelf's and the board's thickness: what stands on them stands this much up)
const BATTERS = { rice: 0xf1e4c2, pesara: 0xb9c46a, rava: 0xeadcb0 };
const COLOUR = { decoction: 0x2a1406, tea: 0x7a3a12, milk: 0xf7f2e6, sugar: 0xffffff, oil: 0xe6c35a, batter: 0xf1e4c2 };
const BOARD = { tomato: 'tomato', chilli: 'green_chilli', okra: 'okra', brinjal: 'brinjal', chicken: 'kodi', fish: 'fish', mutton: 'mutton', prawn: 'prawns' };
const colourOf = (look) => {
  if (look.startsWith('ladle:')) return SIDES[look.slice(6)]?.colour ?? 0xd8c8a0;
  if (look.startsWith('batter:')) return BATTERS[look.slice(7)] ?? COLOUR.batter;
  return COLOUR[look] ?? COLOUR.batter;
};
const POURS = (look) => look.startsWith('batter') || look.startsWith('ladle:') || ['decoction', 'tea', 'milk'].includes(look);
const FULL = new THREE.Euler(0, 0, 0.2); // (a ladle held with batter in it: cup up, as one stood in its pot)
const POT = 0.09; // (how near a pot's middle the ladle dips into it)
const TIPS = (look) => POURS(look) || look === 'oil'; // (what tips over the work as it's held there: the oil's bottle too)
// a dish the food module draws, for what's taken off (or set down)
const drawable = (id) => (id && DISHES[id] ? id : null);
const FALLBACK = { tawa: 'plain_dosa', steamer: 'idli', fryer: 'medu_vada', stove: 'upma', coffee: 'filter_coffee' };

export function createWorktop(food, kind) {
  const kit = food.kit;
  const root = new THREE.Group();
  root.name = `tiffin-worktop-${kind}`;
  const frame = frameOf(kind);
  let own = [];
  const mine = (x) => (own.push(x), x);
  let releases = [];
  const liquid = (c) => mine(new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.25, clearcoat: 0.7 }));
  const flat = (c, rough = 0.7) => mine(new THREE.MeshStandardMaterial({ color: c, roughness: rough }));
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const streamMat = new THREE.MeshPhysicalMaterial({ color: COLOUR.batter, roughness: 0.25, clearcoat: 0.7 });
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.006, 1, 10, 1, true), streamMat);
  stream.visible = false;
  root.add(stream);
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const v = new THREE.Vector3();
  const w = new THREE.Vector3();
  let key = null;
  let items = [];
  let mats = []; // (the shelf and the board under the rows)
  let lifted = null;
  let held = null; // { item, targets, over, at }
  let view = {};

  const steel = () => metal(kit, 'steel');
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
      steel(),
    );
    body.castShadow = body.receiveShadow = true;
    g.add(body);
    if (c != null) {
      const top = new THREE.Mesh(mine(new THREE.CircleGeometry(r * 0.93, 32).rotateX(-Math.PI / 2)), liquid(c));
      top.position.y = h * 0.8;
      g.add(top);
    }
    return g;
  };
  const ladleWith = (c, k = 1) => {
    const l = ladleMesh(kit);
    l.scale.setScalar(k);
    l.rotation.order = 'YXZ';
    if (c != null) {
      const scoop = new THREE.Mesh(mine(new THREE.SphereGeometry(0.03, 20, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.25, 1)), liquid(c));
      scoop.position.y = -0.006;
      l.add(scoop);
    }
    return l;
  };
  const jug = (c, pan) => {
    const g = new THREE.Group();
    const r = pan ? 0.06 : 0.04;
    const h = pan ? 0.06 : 0.1;
    g.add(pot(r, h, c));
    if (pan) g.add(new THREE.Mesh(mine(new THREE.BoxGeometry(0.14, 0.008, 0.02).translate(r + 0.07, h * 0.8, 0)), steel()));
    else {
      const lip = new THREE.Mesh(mine(new THREE.ConeGeometry(0.014, 0.03, 12, 1, true).rotateZ(Math.PI / 2 + 0.5)), steel());
      lip.position.set(-r - 0.006, h - 0.004, 0);
      g.add(lip);
    }
    return g;
  };
  // a squeeze bottle of oil: clear plastic with the oil gold through it, a red cap and its nozzle
  // (the nozzle's tip marked, so the stream falls from there when it's tipped over the work)
  const oilBottle = () => {
    const g = new THREE.Group();
    const r = 0.032;
    const h = 0.15;
    const shell = latheOf([
      [0, 0],
      [r * 0.92, 0],
      [r, 0.01],
      [r, h * 0.82],
      [r * 0.55, h * 0.96],
      [r * 0.5, h],
      [0, h],
    ]);
    const body = new THREE.Mesh(mine(shell), mine(new THREE.MeshPhysicalMaterial({ color: 0xfff4d8, roughness: 0.15, transmission: 0.6, transparent: true, opacity: 0.45, clearcoat: 0.8 })));
    body.renderOrder = 1;
    g.add(body);
    const oil = new THREE.Mesh(mine(new THREE.CylinderGeometry(r * 0.94, r * 0.9, h * 0.62, 24).translate(0, 0.004 + h * 0.31, 0)), liquid(COLOUR.oil));
    g.add(oil);
    const label = new THREE.Mesh(mine(new THREE.CylinderGeometry(r * 1.01, r * 1.01, h * 0.3, 24, 1, true).translate(0, h * 0.38, 0)), flat(0xc8202a, 0.6));
    g.add(label);
    const cap = new THREE.Mesh(mine(new THREE.CylinderGeometry(r * 0.56, r * 0.56, 0.018, 20).translate(0, h + 0.009, 0)), flat(0xc8202a, 0.5));
    g.add(cap);
    const nozzle = new THREE.Mesh(mine(new THREE.ConeGeometry(0.008, 0.04, 12).translate(0, h + 0.018 + 0.02, 0)), flat(0xc8202a, 0.5));
    g.add(nozzle);
    const spout = new THREE.Object3D();
    spout.position.y = h + 0.058;
    g.add(spout);
    g.userData.spout = spout;
    return g;
  };
  // a batter's tag, as a bin wears one (./hud/foodtag.jsx): its grain's picture on the pot's front, to the cook
  const GRAIN = { 'batter:rice': 'rice', 'batter:pesara': 'pesara', 'batter:rava': 'rava', batter: 'rice' };
  const batterTag = (look, r, h) => {
    const face = tagCanvas(128);
    const map = mine(new THREE.CanvasTexture(face));
    map.colorSpace = THREE.SRGBColorSpace;
    const mat = mine(new THREE.SpriteMaterial({ map, transparent: true }));
    const tag = new THREE.Sprite(mat);
    tag.scale.setScalar(0.055);
    // (the cook's way, in the thing's own frame: turned round on the work's left)
    tag.position.set(0, h + 0.012, r * 0.9 * (sideOf(kind) < 0 ? -1 : 1));
    tag.renderOrder = 2;
    const paint = (tries) =>
      paintTag(GRAIN[look] ?? 'rice', null, face).then((drawn) => {
        if (drawn) map.needsUpdate = true;
        else if (tries > 0) setTimeout(() => paint(tries - 1), 400);
      });
    paint(3);
    return tag;
  };
  const lid = (r) => {
    const g = new THREE.Group();
    // (its rim a little off the worktop, not on it: two faces at one height fight)
    g.add(new THREE.Mesh(mine(latheOf([[0, 0.033], [r * 0.5, 0.029], [r, 0.007], [r * 1.02, 0.003], [0, 0.003]])), steel()));
    const knob = new THREE.Mesh(mine(new THREE.SphereGeometry(0.012, 12, 8)), flat(0x2a2018, 0.5));
    knob.position.y = 0.039;
    g.add(knob);
    return g;
  };
  const turner = () => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(mine(new THREE.BoxGeometry(0.09, 0.003, 0.07).translate(-0.045, 0.004, 0)), steel()));
    g.add(new THREE.Mesh(mine(new THREE.BoxGeometry(0.13, 0.014, 0.016).translate(0.065, 0.012, 0)), flat(0x5a3418)));
    return g;
  };
  const bell = () => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(mine(new THREE.CylinderGeometry(0.05, 0.055, 0.012, 24)), flat(0x2a2018, 0.4)));
    const dome = new THREE.Mesh(mine(new THREE.SphereGeometry(0.042, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2)), metal(kit, 'brass'));
    dome.position.y = 0.012;
    const knob = new THREE.Mesh(mine(new THREE.SphereGeometry(0.008, 10, 8)), metal(kit, 'brass'));
    knob.position.y = 0.058;
    g.add(dome, knob);
    return g;
  };
  // a dish, small, on a steel tray
  const onTray = (id, k = MINI) => {
    const g = new THREE.Group();
    const tray = new THREE.Mesh(mine(new THREE.BoxGeometry(0.16, 0.008, 0.12)), steel());
    tray.position.y = 0.004;
    tray.receiveShadow = true;
    g.add(tray);
    const d = food.dish(id);
    releases.push(() => food.release(d));
    d.scale.setScalar(k);
    d.position.y = 0.009;
    g.add(d);
    return g;
  };

  // one thing: its home (what stays: the bucket, the pot, the stack) and what's carried
  function make(tool) {
    const look = tool.look;
    const home = new THREE.Group();
    let carried = new THREE.Group();
    let tip = 0;
    let hit = [0.13, 0.12, 0.13];
    let scoop = null;
    if (kind === 'tawa' && look.startsWith('batter:')) {
      // (the tawa's batters: their pots alone, smaller, dipped into with the one ladle, the spreader's)
      home.add(pot(0.055, 0.07, colourOf(look)));
      home.add(batterTag(look, 0.055, 0.07));
    } else if (look.startsWith('batter') || look.startsWith('ladle:')) {
      home.add(pot(0.07, 0.09, colourOf(look)));
      if (look.startsWith('batter')) home.add(batterTag(look, 0.07, 0.09));
      carried = ladleWith(colourOf(look));
      carried.position.set(0, 0.08, 0);
      carried.rotation.z = 0.2; // (every handle leans the same way, to the cook's right)
      tip = 1.6;
    } else if (look === 'decoction' || look === 'tea' || look === 'milk') {
      carried = jug(colourOf(look), look === 'milk');
      tip = 1.2;
    } else if (look === 'oil') {
      carried = oilBottle();
      // (at the tawa, a little smaller: standing in its cell, not over the batters behind)
      if (kind === 'tawa') carried.scale.setScalar(0.8);
      tip = 2;
      hit = [0.1, 0.24, 0.1];
    } else if (look === 'sugar') {
      home.add(pot(0.045, 0.04, colourOf(look)));
      carried = ladleWith(colourOf(look), 0.55);
      carried.position.set(0, 0.04, 0);
      carried.rotation.z = 0.3;
    } else if (look === 'spreader' || look === 'ladle') {
      // (the tawa's ladle smaller than the stove's: it lies in its cell)
      const k = look === 'spreader' ? 0.64 : 1;
      carried = ladleWith(look === 'spreader' ? COLOUR.batter : null, k);
      // (lying as a ladle's put down: the grip's end on the tray, the bowl tipped up on its back)
      carried.position.set(0, LADLE.r * k + 0.002, 0);
      carried.rotation.z = -0.58;
      // (the spreader's the tawa's one ladle: its scoop of batter seen only once it's dipped in a pot)
      if (look === 'spreader') {
        scoop = carried.children.at(-1);
        scoop.visible = false;
      }
    } else if (look === 'turner') {
      carried = turner();
    } else if (look === 'lid') {
      carried = lid(kind === 'steamer' ? 0.13 : 0.17);
      hit = [0.3, 0.08, 0.3];
    } else if (look === 'dough') {
      carried.add(new THREE.Mesh(mine(new THREE.CapsuleGeometry(0.018, 0.09, 6, 12).rotateZ(Math.PI / 2).translate(0, 0.018, 0)), flat(0xf0dcae)));
    } else if (look === 'davara') {
      carried = pot(0.05, 0.035, null);
    } else if (look === 'bell') {
      carried = bell();
    } else if (look.startsWith('raw:') || look === 'appadam') {
      const plate = new THREE.Mesh(mine(new THREE.CylinderGeometry(0.06, 0.055, 0.006, 32)), steel());
      plate.position.y = 0.003;
      home.add(plate);
      const p = piece(kit, look === 'appadam' ? 'appadam' : look.slice(4), { live: true, seed: 3, brown: [0, 0] });
      releases.push(() => p.dispose?.());
      carried.add(p.group);
      carried.position.y = 0.006;
    } else if (look.startsWith('base:')) {
      const b = look.slice(5);
      for (let k = 0; k < 3; k++) {
        const s = food.serve(b);
        releases.push(() => food.release(s));
        s.scale.setScalar(BASE_SCALE[b] ?? 0.4);
        s.position.y = k * 0.006;
        if (k < 2) home.add(s);
        else carried.add(s);
      }
      carried.position.y = 0.012;
    } else if (look.startsWith('board:')) {
      const id = BOARD[look.slice(6)] ?? look.slice(6);
      carried.add(new THREE.Mesh(mine(new THREE.SphereGeometry(0.04, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.5, 1)), flat(INGREDIENTS[id]?.colour ?? 0xcc8844)));
      hit = [0.3, 0.1, 0.22];
    } else if (look === 'board') {
      hit = [0.34, 0.06, 0.24];
    } else if (look.startsWith('food:')) {
      carried = onTray(drawable(look.slice(5)) ?? 'plain_dosa');
    } else if (look.startsWith('take:')) {
      hit = [0.3, 0.16, 0.3];
    }
    carried.traverse((m) => m.isMesh && (m.castShadow = true));
    const box = new THREE.Mesh(mine(new THREE.BoxGeometry(...hit).translate(0, hit[1] / 2, 0)), hitMat);
    box.userData.tool = tool.id;
    const group = new THREE.Group();
    group.add(home, carried, box);
    return { tool, group, home, carried, hit: box, tip, rest: carried.position.clone(), restRot: carried.rotation.clone(), restScale: carried.scale.x, tipped: 0, up: 0, dish: null, scoop, fill: null };
  }

  // where a thing stands
  function placeOf(tool, i, n, all) {
    const { look } = tool;
    if (look.startsWith('take:') || look === 'board' || look.startsWith('board:') || look === 'davara') {
      if (look.startsWith('take:')) return [0, 0];
      if (look === 'davara') return at(kind, 0.12, 0.2);
      return null; // (the board's: placed by the board, ./spots.js boardAt)
    }
    if (kind === 'plating') {
      if (look.startsWith('base:')) {
        const k = ['plate', 'leaf', 'tumbler'].indexOf(look.slice(5));
        return at(kind, BASES.u, BASES.l + k * 0.18);
      }
      if (look === 'bell') return at(kind, BELL.u, BELL.l);
      if (look.startsWith('food:')) {
        const foods = all.filter((t) => t.look.startsWith('food:'));
        return counterAt(foods.indexOf(tool)).filter((_, k) => k !== 1);
      }
      const sides = all.filter((t) => t.look.startsWith('ladle:') || t.look === 'appadam');
      return sideAt(sides.indexOf(tool));
    }
    return rowsOf(all).places[all.filter(inRow).indexOf(tool)] ?? at(kind, -0.4, 0.3 + i * 0.16);
  }
  // (what stands in the rows: all but the take, the board's, the davara; the plating table has its own)
  const inRow = (t) => !t.bin && !t.look.startsWith('take:') && !t.look.startsWith('board') && t.look !== 'davara';
  const rowsOf = (all) => toolRows(kind, all.filter(inRow).map((t) => t.look));
  // a tray under each row: the pourers' and the hand tools' (at the tawa, the oil's)
  // (each a wooden tray, ./trays.js: the pourers' a lighter wood)
  const matOf = (m) => {
    const t = woodTray({ w: m.long, d: m.deep, lift: MAT, wood: m.kind === 'shelf' ? 0xb98250 : 0xa06a3a });
    releases.push(() => t.dispose());
    t.group.position.set(m.x, 0, m.z);
    t.group.rotation.y = frame.yaw;
    return t.group;
  };

  const clear = () => {
    held = null;
    stream.visible = false;
    for (const i of items) i.group.removeFromParent();
    for (const m of mats) m.removeFromParent();
    mats = [];
    for (const f of releases) f();
    releases = [];
    for (const x of own) x.dispose();
    own = [];
    items = [];
  };

  const api = {
    group: root,
    get holding() {
      return held?.item.tool ?? null;
    },
    show({ anchor, tools, view: v = {}, asOf = null }) {
      view = v;
      const list = (tools ?? []).filter((t) => !t.bin);
      const k = list.map((t) => `${t.id}=${t.look}`).join(',');
      if (k !== key) {
        // (what's in hand stays there as the worktop's laid out again: a dosa poured adds its take, say)
        const was = held && { id: held.item.tool.id, targets: held.targets, over: held.over, at: held.at, fill: held.item.fill, pos: held.item.carried.position.clone(), rot: held.item.carried.rotation.clone(), tipped: held.item.tipped };
        clear();
        key = k;
        const placed = list.filter((t) => placeOf(t, 0, 0, list) !== null || t.look.startsWith('board'));
        for (const [i, t] of placed.entries()) {
          const m = make(t);
          const p = t.look.startsWith('board') ? null : placeOf(t, i, 0, list);
          // (in a row it stands on the shelf or the board)
          if (p) m.group.position.set(p[0], kind !== 'plating' && inRow(t) ? MAT : 0, p[1]);
          // (on the work's left, turned round: handles out to the left, not over the work; or as it lies in its cell)
          const lie = lieOf(kind, t.look);
          m.group.rotation.y = frame.yaw + (lie ? lie.turn : sideOf(kind) < 0 && inRow(t) ? Math.PI : 0);
          root.add(m.group);
          items.push(m);
        }
        if (kind !== 'plating') for (const mat of rowsOf(list).mats) root.add(mats[mats.push(matOf(mat)) - 1]);
        for (const m of items) m.restAt = m.group.position.clone();
        const again = was && items.find((m) => m.tool.id === was.id);
        if (again) {
          held = { item: again, targets: was.targets, over: was.over, at: was.at };
          again.carried.position.copy(was.pos);
          again.carried.rotation.copy(was.rot);
          again.tipped = was.tipped;
          if (was.fill != null && again.scoop) {
            again.fill = was.fill;
            again.scoop.visible = true;
            again.scoop.material.color.setHex(was.fill);
          }
        }
      }
      if (anchor && root.parent !== anchor) anchor.add(root);
      // (what's taken off: the food that's on the work, picked up from it)
      const take = items.find((m) => m.tool.look.startsWith('take:'));
      const want = drawable(asOf) ?? FALLBACK[kind];
      if (take && take.dish !== want) {
        take.carried.clear();
        take.dish = want;
        if (want) take.carried.add(onTray(want, 0.7));
      }
    },
    lift(id) {
      lifted = id;
    },
    pick(ray) {
      if (!items.length || !root.parent) return null;
      for (const h of ray.intersectObject(root, true)) if (h.object.userData.tool) return h.object.userData.tool;
      return null;
    },
    hold(id, targets = []) {
      const item = items.find((i) => i.tool.id === id);
      if (!item) return null;
      held = { item, targets, over: -1, at: null };
      return item.tool;
    },
    // where the pointer is on a level `y` over the worktop, in the station's frame (nothing held)
    point(ray, y = 0) {
      if (!root.parent) return null;
      root.parent.getWorldPosition(v);
      plane.constant = -(v.y + y);
      if (!ray.ray.intersectPlane(plane, v)) return null;
      root.parent.worldToLocal(v);
      return { x: v.x, z: v.z };
    },
    carry(ray) {
      if (!held || !root.parent) return null;
      root.parent.getWorldPosition(v);
      plane.constant = -(v.y + CARRY);
      if (!ray.ray.intersectPlane(plane, v)) return { x: 0, z: 0, over: held.over };
      root.parent.worldToLocal(v);
      const { x, z } = v;
      held.over = held.targets.findIndex((t) => Math.hypot(x - t.x, z - t.z) < t.r);
      const t = held.targets[held.over];
      const pours = POURS(held.item.tool.look) || held.item.fill != null;
      held.at = t && pours ? new THREE.Vector3(t.x, t.y + OVER, t.z) : t && held.item.tool.how === 'circle' ? new THREE.Vector3(x, t.y + 0.03, z) : new THREE.Vector3(x, CARRY, z);
      // (in the thing's own frame: its group stands at home)
      const g = held.item.group;
      held.at.sub(g.position).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -g.rotation.y);
      return { x, z, over: held.over };
    },
    // the ladle dipped: batter of a look in it (a batter's), or none
    fill(id, look) {
      const item = items.find((i) => i.tool.id === id);
      if (!item?.scoop) return false;
      item.fill = look ? colourOf(look) : null;
      item.scoop.visible = item.fill != null;
      if (item.fill != null) item.scoop.material.color.setHex(item.fill);
      return true;
    },
    // the tawa's batter pot at (x, z) in the station's frame: its tool's id, or null
    potAt(x, z) {
      const pot = items.find((i) => i.tool.look.startsWith('batter:') && Math.hypot(i.group.position.x - x, i.group.position.z - z) < POT);
      return pot?.tool.id ?? null;
    },
    drop() {
      if (!held) return null;
      const out = { tool: held.item.tool, over: held.over };
      held = null;
      return out;
    },
    update(dt, t) {
      const k = (n) => 1 - Math.exp(-dt * n);
      stream.visible = false;
      for (const i of items) {
        const c = i.carried;
        const inHand = held?.item === i && held.at;
        const look = i.tool.look;
        // (the food on the work is seen in hand only once it's picked up; the lid on its pot is the close-up's)
        if (look.startsWith('take:')) c.visible = Boolean(inHand);
        // (on its pot, the lid's own place to take it off by is over the pot)
        if (look === 'lid') {
          c.visible = Boolean(inHand) || !view.lid;
          if (!inHand && i.restAt) i.group.position.copy(view.lid ? v.set(0, 0, 0) : i.restAt);
        }
        if (look.startsWith('board:')) c.visible = Boolean(inHand);
        i.up += ((i.tool.id === lifted && !held ? 1 : 0) - i.up) * k(12);
        if (inHand) {
          // (a bottle tipped: held so its nozzle, not its foot, is over where you point, just above it)
          v.copy(held.at);
          if (c.userData.spout) {
            w.copy(c.userData.spout.position).multiplyScalar(c.scale.x).applyEuler(c.rotation);
            v.x -= w.x;
            v.z -= w.z;
            // (and high enough that the nozzle, tipped down, stays a little over the work)
            v.y = Math.max(v.y, held.at.y + 0.05 - w.y);
          }
          c.position.lerp(v, k(18));
          const s = i.restScale * (held.over >= 0 && !TIPS(look) ? 1.2 : 1.08);
          c.scale.setScalar(c.scale.x + (s - c.scale.x) * k(12));
        } else {
          v.copy(i.rest);
          v.y += i.up * 0.014;
          c.position.lerp(v, k(10));
          c.scale.setScalar(c.scale.x + (i.restScale - c.scale.x) * k(10));
        }
        // a pourer tips over where it pours, and a stream falls from it
        const pouring = inHand && (TIPS(look) || i.fill != null) && held.over >= 0;
        i.tipped += ((pouring ? 1 : 0) - i.tipped) * k(10);
        const side = look === 'decoction' || look === 'tea' || look === 'milk' || look === 'oil'; // (tipped sideways: seen side on as it pours)
        // (a ladle with batter in it is held cup up, and tipped over the work to pour)
        const [rest, tip] = i.fill != null && inHand ? [FULL, 1.6] : [i.restRot, i.tip];
        c.rotation.set(rest.x - tip * i.tipped * (side ? 0 : 1), rest.y, rest.z + (side ? tip * i.tipped : 0));
        if (pouring && i.tipped > 0.6) {
          const tg = held.targets[held.over];
          (c.userData.spout ?? c).getWorldPosition(v);
          root.worldToLocal(v);
          const top = v.y - 0.01;
          stream.visible = top > tg.y;
          streamMat.color.setHex(i.fill ?? colourOf(look));
          stream.position.set(v.x, (top + tg.y) / 2, v.z);
          stream.scale.set(1 + Math.sin(t * 30) * 0.08, Math.max(0.01, top - tg.y), 1);
        }
      }
    },
    // the board's things stand on the board (./spots.js boardAt), set by the caller
    placeAt(id, x, z) {
      const m = items.find((i) => i.tool.id === id);
      if (m) m.group.position.set(x, 0, z);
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
