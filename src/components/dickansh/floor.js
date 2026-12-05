// The island's top, built: dark honed slabs, and brass let into them as
// geometry (a painted line is a blur at walking height; a strip of metal is
// sharp at any, and catches the light as metal does). Rings, a flower of
// petals whose tips point at the exhibits, a ring round every plinth, a pale
// kerb inside the rim, and the rim itself: a brass cornice turned on a
// lathe over a stone drum set with bosses.
//
// build({ mats, gold, count }) → { group, dispose }
// (`gold`: the island's own plain gold, for the underside the terraces look up at)

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ISLAND, RING, exhibitSpot } from './island';
import { lathe } from './props/kit';

const LIFT = 0.008; // the brass over the slabs
const CARPET = [21.15, 23.05]; // the red ring (./stairs.js lays it): no brass under it, so nothing fights it for depth
const KERB = [25.95, 26.76];

// a flat strip of metal along a line of [x, z] points, `w` wide, lying face up
function strip(pts, w, out) {
  const n = pts.length;
  if (n < 2) return;
  const pos = [];
  const uv = [];
  const idx = [];
  for (let i = 0; i < n; i++) {
    const [ax, az] = pts[Math.max(0, i - 1)];
    const [bx, bz] = pts[Math.min(n - 1, i + 1)];
    const len = Math.hypot(bx - ax, bz - az) || 1;
    const nx = (-(bz - az) / len) * (w / 2);
    const nz = ((bx - ax) / len) * (w / 2);
    const [x, z] = pts[i];
    pos.push(x + nx, LIFT, z + nz, x - nx, LIFT, z - nz);
    uv.push((x + nx) * 0.4, (z + nz) * 0.4, (x - nx) * 0.4, (z - nz) * 0.4);
    if (i) idx.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  out.push(g);
}

// the same, but only where the line is clear of the carpet
function clipped(pts, w, out) {
  let run = [];
  for (const p of pts) {
    const r = Math.hypot(p[0], p[1]);
    if (r > CARPET[0] && r < CARPET[1]) {
      strip(run, w, out);
      run = [];
    } else run.push(p);
  }
  strip(run, w, out);
}

const circle = (r, w, out, { x = 0, z = 0, seg = 96 } = {}) => {
  const pts = [];
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    pts.push([x + Math.cos(a) * r, z + Math.sin(a) * r]);
  }
  strip(pts, w, out);
};

// a petal: two arcs from r0 to r1 along angle `a`, bellied `belly` apart at the middle
function petal(a, r0, r1, belly, w, seg, out) {
  const c = Math.cos(a);
  const s = Math.sin(a);
  for (const side of [-1, 1]) {
    const pts = [];
    for (let i = 0; i <= seg; i++) {
      const t = i / seg;
      const along = r0 + (r1 - r0) * t;
      const across = side * belly * Math.sin(Math.PI * t);
      pts.push([c * along - s * across, s * along + c * across]);
    }
    clipped(pts, w, out);
  }
}

// a small lozenge of brass, pointing out along `a`
function lozenge(a, r, long, wide, out) {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const at = (along, across) => [c * (r + along) - s * across, LIFT, s * (r + along) + c * across];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...at(-long, 0), ...at(0, wide), ...at(long, 0), ...at(0, -wide)], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  out.push(g);
}

export function build({ mats, gold, count }) {
  const group = new THREE.Group();
  const made = [];
  const keep = (x) => (made.push(x), x);
  const merged = (parts) => {
    const g = keep(mergeGeometries(parts));
    parts.forEach((p) => p.dispose());
    return g;
  };

  // the slabs (their texture runs with the world's own x and z, so a slab is a slab's size)
  const top = new THREE.Mesh(keep(new THREE.CircleGeometry(ISLAND - 0.2, 128).rotateX(-Math.PI / 2)), mats.floor);
  top.receiveShadow = true;
  group.add(top);

  // the brass in them
  const brass = [];
  const ring = Math.max(1, count - 1);
  circle(25.62, 0.05, brass, { seg: 160 });
  circle(25.3, 0.14, brass, { seg: 160 });
  for (let k = 0; k < 40; k++) {
    const a = (k / 40) * Math.PI * 2;
    petal(a, 18.5, 25.3, 0.95, 0.07, 14, brass);
    lozenge(a, 25.3, 0.34, 0.13, brass);
  }
  circle(18.5, 0.16, brass, { seg: 160 });
  circle(18.14, 0.05, brass, { seg: 160 });
  // the flower: a petal to each exhibit of the ring, a ray between each two
  for (let i = 1; i <= ring; i++) {
    const at = exhibitSpot(i, count);
    const a = Math.atan2(at.z, at.x);
    petal(a, 4.75, RING - 1.72, 1.7, 0.09, 26, brass);
    const mid = a + Math.PI / ring;
    strip([[Math.cos(mid) * 8.7, Math.sin(mid) * 8.7], [Math.cos(mid) * 16.2, Math.sin(mid) * 16.2]], 0.05, brass);
    lozenge(mid, 16.5, 0.42, 0.16, brass);
    lozenge(mid, 8.7, 0.3, 0.12, brass);
  }
  circle(8.7, 0.12, brass, { seg: 128 });
  circle(4.75, 0.1, brass);
  circle(4.5, 0.04, brass);
  // a ring round every plinth, and a finer one outside it
  for (let i = 0; i < count; i++) {
    const { x, z, s } = exhibitSpot(i, count);
    circle(1.34 * s, 0.07 * s, brass, { x, z, seg: 56 });
    circle(1.52 * s, 0.025 * s, brass, { x, z, seg: 56 });
  }
  // the kerb's two edges
  circle(KERB[0], 0.06, brass, { seg: 192 });
  const inlay = new THREE.Mesh(merged(brass), mats.inlay);
  inlay.receiveShadow = true;
  group.add(inlay);

  // the kerb: a band of the plinths' pale marble inside the rim
  const kerbGeo = keep(new THREE.RingGeometry(KERB[0], KERB[1], 192, 1).rotateX(-Math.PI / 2).translate(0, LIFT * 0.6, 0));
  {
    // (its veins run round it: u along the band, v across)
    const uv = kerbGeo.attributes.uv;
    const p = kerbGeo.attributes.position;
    for (let i = 0; i < uv.count; i++) {
      const r = Math.hypot(p.getX(i), p.getZ(i));
      uv.setXY(i, (Math.atan2(p.getZ(i), p.getX(i)) / (Math.PI * 2)) * 24, (r - KERB[0]) / (KERB[1] - KERB[0]) * 0.25);
    }
  }
  const kerbMat = mats.own(keep(mats.marble.clone()));
  kerbMat.color.set(0x9c8d7c);
  Object.assign(kerbMat, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  const kerb = new THREE.Mesh(kerbGeo, kerbMat);
  kerb.receiveShadow = true;
  group.add(kerb);

  // the rim: a cornice turned in brass, over the drum
  const profile = [
    [26.74, 0.0], [26.76, 0.09], [26.84, 0.16], [26.96, 0.2], [27.1, 0.2], [27.2, 0.15], [27.25, 0.07], [27.22, 0.0], [27.13, -0.05], [27.15, -0.1], [27.1, -0.16], [27.02, -0.19], [27.02, -0.5], [27.07, -0.53], [27.07, -0.6], [26.98, -0.62],
  ];
  const rimParts = [lathe(profile.slice(0, 12), 160).toNonIndexed()];
  // (and a foot under the drum, where the band of words begins)
  rimParts.push(lathe(profile.slice(12), 160).toNonIndexed());
  // bosses round the drum, four-sided, one to each petal and one between
  const boss = new THREE.ConeGeometry(0.11, 0.09, 4).rotateX(Math.PI / 2).rotateZ(Math.PI / 4).toNonIndexed();
  for (let k = 0; k < 80; k++) {
    const a = (k / 80) * Math.PI * 2;
    rimParts.push(boss.clone().translate(0, -0.34, ISLAND + 0.06).rotateY(a));
  }
  boss.dispose();
  const rim = new THREE.Mesh(merged(rimParts), mats.brass);
  group.add(rim);
  const drumMat = mats.own(keep(mats.floor.clone()));
  drumMat.color.set(0x1c110f);
  const drum = new THREE.Mesh(keep(new THREE.CylinderGeometry(ISLAND + 0.02, ISLAND + 0.02, 0.46, 160, 1, true)), drumMat);
  drum.position.y = -0.33;
  group.add(drum);
  // (the drum wears the slabs once they arrive: the same scan, run round it)
  mats.ready.then(() => {
    if (!mats.floor.map) return;
    for (const slot of ['map', 'normalMap', 'roughnessMap']) {
      const t = keep(mats.floor[slot].clone());
      t.repeat.set(64, 0.18);
      t.needsUpdate = true;
      drumMat[slot] = t;
    }
    drumMat.aoMap = null;
    drumMat.needsUpdate = true;
  });
  // what the terraces look up at
  const under = new THREE.Mesh(keep(new THREE.CircleGeometry(ISLAND, 96).rotateX(Math.PI / 2)), gold);
  under.position.y = -0.6;
  group.add(under);

  return {
    group,
    dispose() {
      for (const d of made) d.dispose();
    },
  };
}
