// What a station's cook works with, set out on its worktop in 3D as a
// counter-service cooking game has its topping bar: when a step's choices
// are things to cook with (./cues.js onShelf: the stove's ingredients, the
// tawa's toppings), a steel bin of each stands in front of the pan, in a
// row or two, filled with the thing itself drawn big, bright and outlined,
// each its own shape (./binlooks.js), its picture on a tag on the bin's
// front (./hud/foodtag.jsx). You take some with the pointer or a finger and
// drag it onto the pan; let go over it and the step takes it (./run.js),
// anywhere else and it goes back. A topping that's on wears a green tick.
// The keys 1–9 take them too, in order, the back row first.
//
// createBins(food) → { show(at | null), update(dt), pick(ray) → id | null,
//   lift(id | null) (the one under the pointer, up a little), hold(id) → bool,
//   carry(ray) → over the pan?, drop(ray) → the id let go over the pan, or null,
//   hop(id), dispose() }
//   at: { kind, anchor (the station's worktop, ./house.js anchors), controls }

import * as THREE from 'three';
import { LOOKS, outlineGeo, pieceGeo } from './binlooks';
import { rng } from './foodkit';
import { STATIONS } from './plan';
import { onShelf } from './cues';
import { foodTag } from './hud/foodtag';
import { TOPPINGS } from './menu';
import { INGREDIENTS } from './stations/stove';

const W = 0.15; // a bin across
const D = 0.12; // and deep
const H = 0.045; // and tall
const WALL = 0.004;
const GAP = [0.014, 0.03]; // between bins in a row, and between the rows (a back bin's tag seen over the front one)
const COLS = 5;
const NEAR = 0.48; // metres out from the work's middle to the front row's middle
const LEFT = 0.1; // the bar sits to the cook's left, clear of the HUD's tickets down the right
const FILL = 0.026; // a heap's or a pool's level in its bin
const LINE = 0.0013; // the outline's width
const PAN = { tawa: 0.25, stove: 0.17 }; // where letting go puts it in
const CARRY = 0.1; // how high what you carry goes over the worktop
const THIN = new Set(['seed', 'peppercorn', 'grain', 'split', 'strand', 'curl', 'shred', 'crumb']); // (too small to outline)

const rounded = (w, d, r) => {
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + r, -d / 2);
  s.lineTo(w / 2 - r, -d / 2);
  s.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + r);
  s.lineTo(w / 2, d / 2 - r);
  s.quadraticCurveTo(w / 2, d / 2, w / 2 - r, d / 2);
  s.lineTo(-w / 2 + r, d / 2);
  s.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - r);
  s.lineTo(-w / 2, -d / 2 + r);
  s.quadraticCurveTo(-w / 2, -d / 2, -w / 2 + r, -d / 2);
  return s;
};

// a heap's height over the bin's floor at (x, z)
const heightOf = (dome) => (x, z) => {
  const nx = (2 * x) / (W - 2 * WALL);
  const nz = (2 * z) / (D - 2 * WALL);
  return FILL + dome * Math.max(0, 1 - nx * nx) * Math.max(0, 1 - nz * nz);
};

function canvasTex(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function createBins(food) {
  const kit = food.kit;
  const root = new THREE.Group();
  root.name = 'tiffin-bins';
  let key = null;
  let kind = null;
  let bins = []; // { id, group, inner, tick, hop, up }
  let lifted = null;
  let held = null; // { id, group }
  const own = []; // (what each set made for itself, let go with it)
  const v = new THREE.Vector3();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  // ── what's shared: the materials, the outline, a bin, a piece's parts ──
  // (smooth shading, a little gloss: the owner's choice over a flat cartoon's steps; the outline stays)
  const paint = (c, rough = 0.55) => kit.get(`mat:bin:${c}:${rough}`, () => new THREE.MeshStandardMaterial({ color: c, roughness: rough }));
  const white = kit.get('mat:bin-white', () => new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.3 }));
  const ink = kit.get('mat:bin-ink', () => new THREE.MeshBasicMaterial({ color: 0x3b1d10, side: THREE.BackSide }));
  const geo = (name, make) => kit.get(`geo:bin:${name}`, make);
  const walls = geo('walls', () => {
    const s = rounded(W, D, 0.016);
    s.holes.push(rounded(W - 2 * WALL, D - 2 * WALL, 0.012));
    return new THREE.ExtrudeGeometry(s, { depth: H, bevelEnabled: false, curveSegments: 6 }).rotateX(-Math.PI / 2);
  });
  const wallsInk = geo('walls-ink', () => outlineGeo(walls, LINE));
  const floor = geo('floor', () => new THREE.ShapeGeometry(rounded(W - 2 * WALL, D - 2 * WALL, 0.012), 6).rotateX(-Math.PI / 2).translate(0, 0.003, 0));
  const fillGeo = (dome) =>
    geo(`fill:${dome}`, () => {
      const g = new THREE.PlaneGeometry(W - 2 * WALL - 0.002, D - 2 * WALL - 0.002, 24, 18).rotateX(-Math.PI / 2);
      const p = g.attributes.position;
      const h = heightOf(dome);
      for (let i = 0; i < p.count; i++) p.setY(i, h(p.getX(i), p.getZ(i)));
      g.computeVertexNormals();
      return g;
    });
  const parts = (maker) => kit.get(`geo:bin-piece:${maker}`, () => ({ list: pieceGeo(maker), dispose() { for (const x of this.list) x.geo.dispose(); } })).list;
  const partInk = (maker, i) => geo(`piece-ink:${maker}:${i}`, () => outlineGeo(parts(maker)[i].geo, LINE));

  // pieces strewn over a bin: an instanced draw for each part of each kind (and its outline behind)
  function strew(into, id, n0, handful = false) {
    const look = LOOKS[id] ?? { fill: { c: INGREDIENTS[id]?.colour ?? TOPPINGS[id]?.colour ?? 0xcccccc, dome: 0.012 }, parts: [] };
    const r = rng(n0 * 131 + id.length * 7);
    const h = look.fill ? heightOf(look.fill.dome) : () => 0.003;
    if (look.fill && !handful) into.add(new THREE.Mesh(fillGeo(look.fill.dome), paint(look.fill.c, look.fill.wet ? 0.12 : 0.8)));
    // (a handful of a heap or a pool: a dollop of it, under a few of what's on it)
    if (look.fill && handful) {
      const blob = new THREE.Mesh(geo('blob', () => new THREE.SphereGeometry(0.04, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1).translate(0, FILL - 0.004, 0)), paint(look.fill.c));
      into.add(blob, new THREE.Mesh(geo('blob-ink', () => outlineGeo(geo('blob', () => null), LINE * 1.6)), ink));
    }
    const iw = W - 2 * WALL - 0.024;
    const id2 = D - 2 * WALL - 0.024;
    for (const [maker, cols, n] of look.parts) {
      const count = handful ? Math.max(1, Math.ceil(n / 3)) : n;
      const list = parts(maker);
      // (spread out evenly, a little at random: a grid of cells, one each, then a second layer)
      const per = Math.max(1, Math.round(count / (look.fill ? 1 : 1.6)));
      const nc = Math.max(1, Math.round(Math.sqrt((per * iw) / id2)));
      const nr = Math.max(1, Math.ceil(per / nc));
      const at = [];
      for (let i = 0; i < count; i++) {
        const cell = i % (nc * nr);
        const layer = Math.floor(i / (nc * nr));
        const x = ((cell % nc) + 0.5 + (r() - 0.5) * 0.8) / nc - 0.5;
        const z = (Math.floor(cell / nc) + 0.5 + (r() - 0.5) * 0.8) / nr - 0.5;
        const px = x * iw;
        const pz = z * id2;
        const y = h(px, pz) + layer * 0.01 - 0.001;
        at.push(new THREE.Matrix4().compose(new THREE.Vector3(px, y, pz), new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 0.4, r() * Math.PI * 2, (r() - 0.5) * 0.4)), new THREE.Vector3(1, 1, 1)));
      }
      list.forEach((part, slot) => {
        const im = kit.keep(new THREE.InstancedMesh(part.geo, white, count));
        const c = new THREE.Color();
        at.forEach((m, i) => {
          im.setMatrixAt(i, m);
          im.setColorAt(i, c.set(list.length > 1 ? (cols[slot] ?? cols[0]) : cols[Math.floor(r() * cols.length)]));
        });
        im.castShadow = true;
        own.push(im);
        into.add(im);
        if (!THIN.has(maker)) {
          const out = kit.keep(new THREE.InstancedMesh(partInk(maker, slot), ink, count));
          at.forEach((m, i) => out.setMatrixAt(i, m));
          own.push(out);
          into.add(out);
        }
      });
    }
  }

  // a bin: its walls and floor, what's in it, its tag
  function bin(id, n) {
    const g = new THREE.Group();
    g.userData.bin = id;
    const inner = new THREE.Group();
    g.add(inner);
    const steel = kit.get('mat:bin-steel', () => new THREE.MeshStandardMaterial({ color: 0xe6e9ec, metalness: 0.45, roughness: 0.35 }));
    inner.add(new THREE.Mesh(walls, steel), new THREE.Mesh(wallsInk, ink), new THREE.Mesh(floor, paint(0xb8c0c8)));
    strew(inner, id, n);
    // its picture on a tag on its front, drawn once the svg's in
    const mat = new THREE.SpriteMaterial({ transparent: true, opacity: 0 });
    own.push(mat);
    const tag = new THREE.Sprite(mat);
    tag.scale.setScalar(0.05);
    tag.position.set(0, 0.034, D / 2 + 0.006);
    tag.renderOrder = 2;
    g.add(tag);
    foodTag(id, INGREDIENTS[id]?.colour ?? TOPPINGS[id]?.colour).then((c) => {
      if (!c || !own.includes(mat)) return;
      mat.map = canvasTex(c);
      own.push(mat.map);
      mat.opacity = 1;
      mat.needsUpdate = true;
    });
    // the tick it wears while it's on
    const tick = new THREE.Sprite(kit.get('mat:bin-tick', () => new THREE.SpriteMaterial({ map: canvasTex(tickCanvas()) })));
    tick.scale.setScalar(0.024);
    tick.position.set(0.022, 0.054, D / 2 + 0.008);
    tick.renderOrder = 3;
    tick.visible = false;
    g.add(tick);
    return { id, group: g, inner, tick, hop: 0, up: 0 };
  }

  const clear = () => {
    api.drop(null);
    for (const b of bins) b.group.removeFromParent();
    for (const x of own) kit.release(x);
    own.length = 0;
    bins = [];
  };

  const api = {
    group: root,
    show(at) {
      const c = at?.controls;
      if (!at || !onShelf(c)) {
        if (key) {
          clear();
          root.removeFromParent();
          key = null;
        }
        return;
      }
      const next = `${at.kind}:${c.options.map((o) => o.id).join(',')}`;
      if (next !== key) {
        clear();
        key = next;
        kind = at.kind;
        const s = STATIONS[at.kind];
        // toward the cook (u) and to their right (l), from the work's middle
        const cx = (s.box[0] + s.box[1]) / 2;
        const cz = (s.box[2] + s.box[3]) / 2;
        const u = new THREE.Vector2(s.stand[0] - cx, s.stand[1] - cz).normalize();
        const l = new THREE.Vector2(u.y, -u.x);
        const n = c.options.length;
        const rows = Math.ceil(n / COLS);
        const yaw = Math.atan2(-l.y, l.x); // (a bin's x along the row, its z toward the cook)
        c.options.forEach((o, i) => {
          const row = Math.floor(i / COLS); // (the back row first)
          const inRow = row < rows - 1 ? COLS : n - COLS * (rows - 1);
          const col = i % COLS;
          const side = (col - (inRow - 1) / 2) * (W + GAP[0]) - LEFT;
          const along = NEAR - (rows - 1 - row) * (D + GAP[1]);
          const b = bin(o.id, i + 1);
          b.group.position.set(u.x * along + l.x * side, 0, u.y * along + l.y * side);
          b.group.rotation.y = yaw;
          root.add(b.group);
          bins.push(b);
        });
      }
      if (root.parent !== at.anchor) at.anchor.add(root);
      const on = new Set(c.type === 'tap' ? (c.picked ?? []) : []);
      for (const b of bins) b.tick.visible = on.has(b.id);
    },
    lift(id) {
      lifted = id;
    },
    hop(id) {
      const b = bins.find((x) => x.id === id);
      if (b) b.hop = 1;
    },
    update(dt) {
      for (const b of bins) {
        b.hop = Math.max(0, b.hop - dt * 3);
        b.up += ((b.id === lifted || b.id === held?.id ? 1 : 0) - b.up) * (1 - Math.exp(-dt * 12));
        b.inner.position.y = Math.sin(b.hop * Math.PI) * 0.03 + b.up * 0.01;
      }
    },
    pick(ray) {
      if (!bins.length || !root.parent) return null;
      for (const h of ray.intersectObject(root, true)) {
        let o = h.object;
        while (o && o.userData.bin == null) o = o.parent;
        if (o) return o.userData.bin;
      }
      return null;
    },
    // take a handful from a bin: some of what's in it, to carry
    hold(id) {
      const b = bins.find((x) => x.id === id);
      if (!b) return false;
      api.drop(null);
      const g = new THREE.Group();
      strew(g, id, 99, true);
      // (a scoop of it: the bin's contents, without the bin, smaller)
      g.scale.setScalar(0.6);
      g.position.copy(b.group.position);
      g.position.y = CARRY;
      g.rotation.y = b.group.rotation.y;
      root.add(g);
      held = { id, group: g };
      return true;
    },
    carry(ray) {
      if (!held || !root.parent) return false;
      root.parent.getWorldPosition(v);
      plane.constant = -(v.y + CARRY);
      if (!ray.ray.intersectPlane(plane, v)) return false;
      root.worldToLocal(v);
      held.group.position.set(v.x, CARRY, v.z);
      const over = Math.hypot(v.x, v.z) < (PAN[kind] ?? 0.2);
      held.group.scale.setScalar(over ? 0.72 : 0.6);
      return over;
    },
    drop(ray) {
      if (!held) return null;
      const over = ray ? api.carry(ray) : false;
      const id = held.id;
      held.group.removeFromParent();
      held = null;
      return over ? id : null;
    },
    dispose() {
      clear();
      root.removeFromParent();
    },
  };
  return api;
}

// a green tick in a white ring, for a topping that's on
function tickCanvas() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#3aa845';
  g.strokeStyle = '#3b1d10';
  g.lineWidth = 6;
  g.beginPath();
  g.arc(32, 32, 26, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.strokeStyle = '#ffffff';
  g.lineWidth = 8;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(20, 33);
  g.lineTo(29, 42);
  g.lineTo(45, 23);
  g.stroke();
  return c;
}
