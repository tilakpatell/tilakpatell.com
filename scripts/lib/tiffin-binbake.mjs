// The Tiffin Room's pans, settled by physics (docs/health/RULES.md, “Piles are
// set by physics, as in Blender”): each pan's pieces dropped in as rigid
// bodies with hull colliders (one a part), onto its bed and between its walls, let come to
// rest, and their poses written down for the game to read
// (src/components/dickansh/tiffin/bins.js), so no piece passes through
// another and none floats. A pan marked `pile` in binlooks.js has its first
// part poured in, a layer at a time, until it stands at the rim all over;
// the rest come in their counts after it (the ice over the fish). Specks too
// small to settle (THIN) and a pool's ladle (it stands in it, held) are
// left to the game.
//
// The engine is the site's (src/lib/physics/world.js, createPhysics); the
// world is ten times the pan's size, since Rapier's tolerances are set for
// metres and a pan's pieces are centimetres; it steps at 240 Hz with
// continuous collision on, so a thin leaf can't pass through another.
//
//   bake(ids, log) → { [id]: { sig, parts: [ints per part | null] } }, a
//     piece eight ints: x, y, z (in 1e-5 m), its turn as a quaternion
//     (×1e4), and which of its colours it wears

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createPhysics } from '../../src/lib/physics/world.js';
import { D, FULL, H, LOOKS, SMALL, W, WALL, bedOf, pieceGeo, settles, sigOf } from '../../src/components/dickansh/tiffin/binlooks.js';
import { rng } from '../../src/components/dickansh/tiffin/foodkit.js';
import { panGeo } from '../../src/components/dickansh/tiffin/binpan.js';

const S = 10; // (the world's scale)
const HZ = 240;
const IW = W - 2 * WALL;
const ID = D - 2 * WALL;
const CAP = 320; // the most a pan is poured, whatever it is
const OVER = 0.012; // how far over the rim a heap may stand, or a piece's own height if more: what's above is taken off
const REST = 1.6; // seconds a batch is given to settle, at most
const GRID = [15, 12]; // the cells a pan's fullness is judged on

const PAN = (() => {
  const g = panGeo();
  return { verts: Float32Array.from(g.attributes.position.array, (x) => x * S), tris: Uint32Array.from(g.index.array) };
})();

export const baked = (id) => {
  const look = LOOKS[id];
  return Boolean(look && look.parts.some(([m]) => settles(m)));
};

// a piece's points (for where its top is), its box, and a hull for each of its parts: a
// piece of several parts (a drumstick's meat and its bone) collides as all of them, so a
// thin bone can lie in the hollow by another's meat, not held off by one hull round both
function shapeOf(maker) {
  const parts = pieceGeo(maker).map(({ geo }) => {
    const x = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(x.attributes)) if (k !== 'position') x.deleteAttribute(k);
    return x;
  });
  const g = mergeGeometries(parts);
  g.computeBoundingBox();
  // (a few hundred of its points are plenty for a hull)
  const pointsOf = (geo, most) => {
    const p = geo.attributes.position;
    const step = Math.max(1, Math.floor(p.count / most));
    const out = [];
    for (let i = 0; i < p.count; i += step) out.push(new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i)));
    return out;
  };
  const pts = pointsOf(g, 400);
  const box = g.boundingBox;
  const size = box.getSize(new THREE.Vector3());
  const hulls = parts.map((x) => new Float32Array(pointsOf(x, 300).flatMap((v) => [v.x * S, v.y * S, v.z * S])));
  return { pts, box, size, colliders: hulls.map((h) => ({ shape: 'hull', args: [h] })) };
}

const hashOf = (s) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;

async function settle(id, log) {
  const look = LOOKS[id];
  const p = await createPhysics({ gravity: -9.81, maxSpeed: Infinity });
  p.world.timestep = 1 / HZ;
  const r = rng(hashOf(id));
  const h = bedOf(look);
  // the bed: the heap's top as a mesh; the pan's inside as the game draws it (its cove, its
  // walls coming in); and four walls round it, tall enough to hold a pour
  const [NX, NZ] = [28, 22];
  const verts = [];
  const tris = [];
  for (let j = 0; j <= NZ; j++) {
    for (let i = 0; i <= NX; i++) {
      const [x, z] = [(i / NX - 0.5) * IW, (j / NZ - 0.5) * ID];
      verts.push(x * S, h(x, z) * S, z * S);
    }
  }
  for (let j = 0; j < NZ; j++) {
    for (let i = 0; i < NX; i++) {
      const a = j * (NX + 1) + i;
      tris.push(a, a + NX + 1, a + 1, a + 1, a + NX + 1, a + NX + 2);
    }
  }
  const T = 0.02; // (a wall's thickness)
  const HH = 2 * H;
  const wall = (x, z, hx, hz) => ({ shape: 'cuboid', args: [hx * S, HH * S, hz * S], position: [x * S, HH * S, z * S] });
  const fixed = p.add({
    type: 'fixed',
    position: [0, 0, 0],
    friction: 0.9,
    restitution: 0,
    group: 'floor',
    colliders: [
      { shape: 'trimesh', args: [new Float32Array(verts), new Uint32Array(tris)] },
      { shape: 'trimesh', args: [PAN.verts, PAN.tris] },
      wall(-IW / 2 - T / 2, 0, T / 2, ID / 2 + T),
      wall(IW / 2 + T / 2, 0, T / 2, ID / 2 + T),
      wall(0, -ID / 2 - T / 2, IW / 2 + T, T / 2),
      wall(0, ID / 2 + T / 2, IW / 2 + T, T / 2),
    ],
  });

  const pieces = []; // { body, part, v, shape }
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v3 = new THREE.Vector3();
  // the highest point of every piece so far, over each cell of the pan
  const tops = () => {
    const cells = new Float32Array(GRID[0] * GRID[1]);
    for (let j = 0; j < GRID[1]; j++) for (let i = 0; i < GRID[0]; i++) cells[j * GRID[0] + i] = h(((i + 0.5) / GRID[0] - 0.5) * IW, ((j + 0.5) / GRID[1] - 0.5) * ID);
    let high = Math.max(...cells); // (the bed's top, before anything's on it)
    for (const x of pieces) {
      const t = x.body.body.translation();
      const o = x.body.body.rotation();
      q.set(o.x, o.y, o.z, o.w);
      for (const pt of x.shape.pts) {
        v3.copy(pt).applyQuaternion(q).add({ x: t.x / S, y: t.y / S, z: t.z / S });
        const i = Math.floor((v3.x / IW + 0.5) * GRID[0]);
        const j = Math.floor((v3.z / ID + 0.5) * GRID[1]);
        high = Math.max(high, v3.y);
        if (i >= 0 && j >= 0 && i < GRID[0] && j < GRID[1]) cells[j * GRID[0] + i] = Math.max(cells[j * GRID[0] + i], v3.y);
      }
    }
    return { cells, high };
  };
  // how far a piece stands over where it may: over the rim by a heap's allowance, or (on a
  // bed heaped higher than that) over the bed under it by its own size; a look's `over`, if it
  // names one, is its own allowance (a heap of long pieces lies at the rim, none stood up over it)
  const over = (x) => {
    const t = x.body.body.translation();
    const o = x.body.body.rotation();
    q.set(o.x, o.y, o.z, o.w);
    let high = -Infinity;
    for (const pt of x.shape.pts) high = Math.max(high, v3.copy(pt).applyQuaternion(q).y + t.y / S);
    const big = Math.max(x.shape.size.x, x.shape.size.y, x.shape.size.z);
    const limit = look.over != null ? H + look.over : Math.max(H + Math.max(OVER, x.shape.size.y * 0.9), h(t.x / S, t.z / S) + big + 0.003);
    return high - limit;
  };
  const rest = () => {
    for (let s = 0; s < REST * HZ; s++) {
      p.world.step();
      if (s % 24 === 23 && pieces.every((x) => x.body.body.isSleeping())) break;
    }
  };
  // a layer of them dropped from just over what's there, spread so none starts in another
  const drop = (pi, shape, count, variants) => {
    const d = Math.max(shape.size.x, shape.size.z) * 1.08;
    const [nx, nz] = [Math.max(1, Math.floor(IW / d)), Math.max(1, Math.floor(ID / d))];
    const cells = [];
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) cells.push([i, j]);
    for (let i = cells.length - 1; i > 0; i--) {
      const k = Math.floor(r() * (i + 1));
      [cells[i], cells[k]] = [cells[k], cells[i]];
    }
    // (set down just over what's under it, not dropped from over the heap's top: a few
    // strewn over a heap stay where they're put, not rolled down to the walls)
    const { cells: under } = tops();
    const n = Math.min(count, cells.length);
    for (let k = 0; k < n; k++) {
      const [i, j] = cells[k];
      const x = ((i + 0.5 + (r() - 0.5) * 0.3) / nx - 0.5) * (IW - d) * (nx > 1 ? 1 : 0);
      const z = ((j + 0.5 + (r() - 0.5) * 0.3) / nz - 0.5) * (ID - d) * (nz > 1 ? 1 : 0);
      let below = 0;
      for (let jj = 0; jj < GRID[1]; jj++) {
        for (let ii = 0; ii < GRID[0]; ii++) {
          const [gx, gz] = [((ii + 0.5) / GRID[0] - 0.5) * IW, ((jj + 0.5) / GRID[1] - 0.5) * ID];
          if (Math.abs(gx - x) < d * 0.6 && Math.abs(gz - z) < d * 0.6) below = Math.max(below, under[jj * GRID[0] + ii]);
        }
      }
      q.setFromEuler(e.set((r() - 0.5) * 0.4, r() * Math.PI * 2, (r() - 0.5) * 0.4));
      const body = p.add({
        type: 'dynamic',
        position: [x * S, (below - shape.box.min.y + 0.002 + shape.size.y * 0.3) * S, z * S],
        rotation: [q.x, q.y, q.z, q.w],
        linearDamping: 2,
        angularDamping: 4,
        friction: 1.2,
        restitution: 0,
        colliders: shape.colliders,
      });
      body.body.enableCcd(true);
      pieces.push({ body, part: pi, v: Math.floor(r() * variants), shape });
    }
    rest();
    return n;
  };

  // the grid: every piece in its own cell, turned only a little (a long one along the pan),
  // in as many layers as fill it from what's there to the rim and over (or `layers`)
  const stack = (pi, shape, variants, layers) => {
    // (packed close, a long piece along the pan; each set spinning, so the stack tumbles as
    // it falls and comes to rest in a heap, not in the rows it started in)
    const long = Math.max(shape.size.x, shape.size.z) > 1.6 * Math.min(shape.size.x, shape.size.z);
    const big = Math.max(shape.size.x, shape.size.z);
    const [cx, cz] = long ? [shape.size.x * 1.05, shape.size.z * 1.1 + 0.15 * shape.size.x] : [big * 1.08, big * 1.08];
    const cy = shape.size.y * 1.1 + 0.2 * big + 0.002;
    const [nx, nz] = [Math.max(1, Math.floor(IW / cx)), Math.max(1, Math.floor(ID / cz))];
    const now = tops();
    const base = layers ? Math.min(...now.cells) : now.high;
    // (a top-up only over where it's still low)
    const at = (x, z) => {
      const i = Math.min(GRID[0] - 1, Math.max(0, Math.floor((x / IW + 0.5) * GRID[0])));
      const j = Math.min(GRID[1] - 1, Math.max(0, Math.floor((z / ID + 0.5) * GRID[1])));
      return now.cells[j * GRID[0] + i];
    };
    const low = (x, z) => !layers || at(x, z) < H - shape.size.y * 0.5 - 0.002;
    const want = H + Math.max(OVER, shape.size.y * 0.9);
    const ny = Math.max(1, Math.min(layers ?? Math.ceil(((want - base) * 1.9) / cy) + 1, Math.floor((CAP - pieces.length) / (nx * nz))));
    const [sx, sz] = [(IW - nx * cx) / 2, (ID - nz * cz) / 2];
    for (let l = 0; l < ny; l++) {
      for (let j = 0; j < nz; j++) {
        for (let i = 0; i < nx; i++) {
          // (each layer a little offset from the last, so they don't fall as columns)
          const off = l % 2 ? 0.5 : -0.5;
          const x = -IW / 2 + sx + (i + 0.5 + (r() - 0.5) * 0.1) * cx + off * Math.min(cx, IW - nx * cx) * 0.9;
          const z = -ID / 2 + sz + (j + 0.5 + (r() - 0.5) * 0.1) * cz + off * Math.min(cz, ID - nz * cz) * 0.9;
          if (!low(x, z)) continue;
          const yaw = long ? (r() < 0.5 ? 0 : Math.PI) + (r() - 0.5) * 0.25 : r() * Math.PI * 2;
          q.setFromEuler(e.set((r() - 0.5) * 0.3, yaw, (r() - 0.5) * 0.3));
          const body = p.add({
            type: 'dynamic',
            position: [Math.min(IW / 2 - cx / 2, x) * S, ((layers ? at(x, z) + big * 0.5 : base) + 0.003 + (l + 0.5) * cy - shape.box.min.y - shape.size.y / 2) * S, z * S],
            rotation: [q.x, q.y, q.z, q.w],
            linearDamping: 0.5,
            angularDamping: 1,
            friction: 0.8,
            restitution: 0.02,
            colliders: shape.colliders,
          });
          body.body.enableCcd(true);
          body.body.setAngvel({ x: (r() - 0.5) * 10, y: (r() - 0.5) * 6, z: (r() - 0.5) * 10 }, true);
          body.body.setLinvel({ x: (r() - 0.5) * 0.6, y: 0, z: (r() - 0.5) * 0.6 }, true);
          pieces.push({ body, part: pi, v: Math.floor(r() * variants), shape });
        }
      }
    }
    rest();
    rest();
  };

  for (const [pi, [maker, cols, n]] of look.parts.entries()) {
    if (!settles(maker)) continue;
    const shape = shapeOf(maker);
    const variants = pieceGeo(maker).length > 1 ? 1 : cols.length;
    const small = Math.max(shape.size.x, shape.size.z) / 2 <= SMALL;
    if (look.pile === maker) {
      // stacked in a grid over the pan, as tall as it takes to fill it (and more, for
      // what settles into the gaps), and let fall all at once; topped up a layer or two
      // where it came to rest short of the rim
      const tol = shape.size.y * 0.5 + 0.002;
      stack(pi, shape, variants, null);
      for (let k = 0; k < 6; k++) {
        const { cells } = tops();
        if (cells.filter((y) => y >= H - tol).length / cells.length >= 0.9 || pieces.length >= CAP) break;
        stack(pi, shape, variants, 2);
      }
    } else {
      let left = n > 2 && small ? Math.round(n * FULL) : n;
      while (left > 0) left -= drop(pi, shape, left, variants);
    }
  }
  rest();

  // what's at rest, heaped no higher than the rim allows and inside the pan, and seen: a
  // piece buried under the rest, that no eye looking down into the pan can reach, is left
  // out (drawn, it'd cost as much as one on top, for nothing)
  const parts = look.parts.map(() => null);
  const shown = pieces.filter((x) => {
    const t = x.body.body.translation();
    const inside = Math.abs(t.x / S) < IW / 2 && Math.abs(t.z / S) < ID / 2 && t.y > -0.01;
    return inside && over(x) <= 0;
  });
  const out = new Set(pieces.filter((x) => !shown.includes(x)));
  for (const x of pieces) if (out.has(x)) p.remove(x.body);
  // (the four tall walls that hold a pour aren't there to the eye: only the pan's own)
  const walls = new Set(fixed.colliders.slice(2).map((c) => c.handle));
  const seenOf = seen(p, walls);
  let kept = 0;
  let hid = 0;
  for (const x of shown) {
    if (!seenOf(x)) {
      hid++;
      continue;
    }
    const t = x.body.body.translation();
    const o = x.body.body.rotation();
    q.set(o.x, o.y, o.z, o.w);
    const list = (parts[x.part] ??= []);
    list.push(...[t.x / S, t.y / S, t.z / S].map((u) => Math.round(u * 1e5)), ...[q.x, q.y, q.z, q.w].map((u) => Math.round(u * 1e4)), x.v);
    kept++;
  }
  p.dispose();
  log(`${id}: ${kept} of ${pieces.length} pieces at rest and seen (${hid} buried)`);
  return { sig: sigOf(id), parts };
}

// whether a piece can be seen: a ray from any of a few dozen points on it, toward any of a
// cone of eyes looking down into the pan (straight down, and from every side at two slants),
// that gets out over the pieces and the pan's rim without meeting anything else
const EYES = (() => {
  const out = [new THREE.Vector3(0, 1, 0)];
  for (const tilt of [0.45, 0.9]) for (let k = 0; k < 8; k++) out.push(new THREE.Vector3(Math.sin(tilt) * Math.cos((k * Math.PI) / 4), Math.cos(tilt), Math.sin(tilt) * Math.sin((k * Math.PI) / 4)));
  return out;
})();
const SAMPLES = 48;
const CLEAR = H + 0.07; // (over everything heaped in a pan: a ray up to here met nothing)
function seen(p, walls) {
  const { RAPIER, world } = p;
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 });
  return (x) => {
    const t = x.body.body.translation();
    const o = x.body.body.rotation();
    q.set(o.x, o.y, o.z, o.w);
    const pts = x.shape.pts;
    const step = Math.max(1, Math.floor(pts.length / SAMPLES));
    for (let i = 0; i < pts.length; i += step) {
      v.copy(pts[i]).multiplyScalar(S).applyQuaternion(q).add(t);
      for (const d of EYES) {
        const reach = ((CLEAR - v.y / S) / d.y) * S;
        if (reach <= 0) return true;
        ray.origin = { x: v.x + d.x * 0.002, y: v.y + d.y * 0.002, z: v.z + d.z * 0.002 };
        ray.dir = { x: d.x, y: d.y, z: d.z };
        const hit = world.castRay(ray, reach, true, undefined, undefined, undefined, x.body.body, (c) => !walls.has(c.handle));
        if (!hit) return true;
      }
    }
    return false;
  };
}

export async function bake(ids = Object.keys(LOOKS).filter(baked), log = () => {}) {
  const out = {};
  for (const id of ids) out[id] = await settle(id, log);
  return out;
}
