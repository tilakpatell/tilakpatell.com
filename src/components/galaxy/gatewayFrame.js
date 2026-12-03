// The hyperspace gate's frame, built (gatewayPlan.js has its numbers): a
// station in that galaxy's own grey. One great ring of plate, deep as well
// as wide: its front stepped down to a throat that slopes in to the mouth, a
// trench of lights round its outer wall and ports along its hull, the mouth's
// light painted on every face that sees it; hyperdrive nacelles on heavy
// anchors outside it, their nozzles burning blue; a command tower on its
// upper arc, turrets and machinery crusting its terraces and its wall; one
// stretch left as ribs and girders round a bare spine; field projectors
// round the inner terrace, turned in at the mouth; and a lighter ring
// turning close about it. Real geometry under the map's lights, so it reads
// as a built thing, huge, with the ship a speck beside it.
//
// buildFrame(r, { small, hull }) → { group, update(t), dispose() }
// r: the gate's radius. hull(colour, { repeat, metal }) → a plated material
// (the map's own, universe/kit.js's, handed in by planets.js); without one
// the frame is plain grey metal. The group's +y is the gate's front.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { sharpen } from '../../lib/three/textures';
import { COLLIMATOR, EMITTER, GAP, NACELLE, RING, SHELVES, TERRACES, TOWER, WALLS, alongOutline, inGap, mouthLight, nacelleAt, outlineLength, podOutline, ringOutline, spotsOf } from './gatewayPlan';

const TAU = Math.PI * 2;
const HULL = '#c6ccd2'; // the pale grey of a capital ship's plating
const WORKS = '#a9b0b8'; // its machinery, a shade down
const DARK = '#4a5059'; // girders, pylons, the trench's walls
// the gate's blue, hot enough to glow in the bloom (the map blooms what's past 1.7)
const BLUE = [0.5, 0.82, 1.9];

// An outline swept round the y axis into a ring, each of its edges a flat
// band with its own normal (a lathe would round the corners off: this is cut
// metal). v runs along the outline in gate radii; u runs round the ring in
// whole units, as near gate radii as closes it (`round`), so a texture that
// repeats a whole number of times a unit meets itself at the join. `only`
// keeps the edges it says yes to (by the edge's own normal, [out, up]);
// `arc` sweeps only from one angle to another.
function sweep(outline, segments, { closed = true, round = 8, only = null, arc = [0, TAU] } = {}) {
  const pos = [];
  const nor = [];
  const uv = [];
  const idx = [];
  let v0 = 0;
  const steps = Math.max(2, Math.round((segments * (arc[1] - arc[0])) / TAU));
  const edges = closed ? outline.length : outline.length - 1;
  for (let e = 0; e < edges; e++) {
    const [ax, ay] = outline[e];
    const [bx, by] = outline[(e + 1) % outline.length];
    const len = Math.hypot(bx - ax, by - ay);
    if (len < 1e-9) continue;
    // (anticlockwise outline: the outside is on the right of the way round)
    const nx = (by - ay) / len;
    const ny = -(bx - ax) / len;
    if (only && !only(nx, ny)) {
      v0 += len;
      continue;
    }
    const base = pos.length / 3;
    for (let s = 0; s <= steps; s++) {
      const th = arc[0] + (s / steps) * (arc[1] - arc[0]);
      const [c, sn] = [Math.cos(th), Math.sin(th)];
      pos.push(ax * c, ay, ax * sn, bx * c, by, bx * sn);
      nor.push(nx * c, ny, nx * sn, nx * c, ny, nx * sn);
      const u = (th / TAU) * round;
      uv.push(u, v0, u, v0 + len);
    }
    for (let s = 0; s < steps; s++) {
      const i = base + s * 2;
      idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
    }
    v0 += len;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// a geometry made in the section's own plane (x out from the middle, y along
// the axis, z round the ring), stood at `angle` round it
const at = (g, angle) => g.rotateY(-angle);
// a box at `angle` round a ring of `radius`: [across, along the axis, round the ring]
const boxAt = (radius, angle, [w, d, l], y = 0) => at(new THREE.BoxGeometry(w, d, l).translate(radius, y, 0), angle);
// a little square girder's outline, about a point of the section
const square = (x, y, s) => [
  [x - s, y - s],
  [x + s, y - s],
  [x + s, y + s],
  [x - s, y + s],
];
// several geometries as one (each as loose triangles, so a box and a lathe
// can share a mesh); `each` is given every one of them first
function merge(list, each = null) {
  const loose = list.map((g) => (g.index ? g.toNonIndexed() : g));
  for (const g of loose) for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
  if (each) loose.forEach(each);
  const out = mergeGeometries(loose);
  for (const g of new Set([...list, ...loose])) g.dispose();
  return out;
}

const lcg = (seed) => {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
};

// a light as a canvas takes it (the canvas is sRGB; the light is not)
const css = (rgb) => `rgb(${rgb.map((c) => Math.round(255 * Math.min(1, Math.max(0, c)) ** (1 / 2.2))).join(',')})`;
// a row of ports: small lit windows, warm, a few blue, a few together and then a long dark stretch
function portRow(g, rand, y, w) {
  let x = rand() * 60;
  while (x < w - 4) {
    const n = 1 + Math.floor(rand() * 5);
    for (let i = 0; i < n && x < w - 4; i++) {
      if (rand() < 0.6) {
        const k = rand();
        g.fillStyle = k < 0.15 ? '#9fd0ff' : k < 0.7 ? '#ffd9a0' : '#fff1d6';
        g.fillRect(Math.round(x), y, 1, 2);
      }
      x += 4;
    }
    x += 24 + rand() * 110;
  }
}
const tile = (c) => {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  sharpen(t);
  return t;
};

// The ports along a hull (a tile: it repeats round). Its ground is not quite
// black: a breath of light on the plate, so a dark side is a shape and not a
// hole in the stars.
function portsTexture(small) {
  const [w, h] = small ? [512, 64] : [1024, 128];
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#1d232b';
  g.fillRect(0, 0, w, h);
  const rand = lcg(20260);
  const rows = small ? 6 : 12;
  for (let row = 0; row < rows; row++) portRow(g, rand, Math.round(((row + 0.5) / rows) * h), w);
  return tile(c);
}

// The ring's own light, painted: the map has no lamp to spare for the gate,
// and the gate is lit by its mouth, so every face of the section is given
// what the mouth throws on it (the plan's mouthLight), plate by plate, each
// plate a little more or less than the next; and its ports over that. Across
// is a gate radius round the ring; up is the whole outline, once.
const GLARE = [0.62, 0.78, 1.0]; // the mouth's light, on grey plate
function lightTexture(outline, small) {
  const [w, h] = small ? [512, 256] : [1024, 512];
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  const all = outlineLength(outline);
  const rand = lcg(4077);
  let v0 = 0;
  outline.forEach(([ax, ay], i) => {
    const [bx, by] = outline[(i + 1) % outline.length];
    const len = Math.hypot(bx - ax, by - ay);
    const lit = mouthLight([(ax + bx) / 2, (ay + by) / 2], [(by - ay) / len, -(bx - ax) / len]) ** 0.8 * 0.36;
    // (a canvas's rows run down, and the outline's way up it)
    const y0 = Math.round(h * (1 - (v0 + len) / all));
    const y1 = Math.max(y0 + 1, Math.round(h * (1 - v0 / all)));
    v0 += len;
    for (let y = y0; y < y1; ) {
      const tall = Math.min(y1 - y, 7 + Math.floor(rand() * 12));
      for (let x = 0; x < w; ) {
        const wide = 12 + Math.floor(rand() * 64);
        const k = 0.66 + rand() * 0.46;
        g.fillStyle = css(GLARE.map((ch) => 0.013 + ch * lit * k));
        g.fillRect(x, y, wide, tall);
        x += wide;
      }
      y += tall;
    }
    for (let y = y0 + 3; y < y1 - 3; y += small ? 9 : 11) portRow(g, rand, y, w);
  });
  const t = tile(c);
  t.repeat.set(1, 1 / all);
  return t;
}

// The trench's lights: lamps in a row with dark between, and a brighter
// pulse that chases round as the texture slides
function runTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 4;
  const g = c.getContext('2d');
  g.fillStyle = '#1c2a3c';
  g.fillRect(0, 0, 256, 4);
  for (let x = 0; x < 256; x += 16) {
    g.fillStyle = '#e6eeff';
    g.fillRect(x + 3, 0, 8, 4);
  }
  const pulse = g.createLinearGradient(150, 0, 256, 0);
  pulse.addColorStop(0, 'rgba(255,255,255,0)');
  pulse.addColorStop(0.85, 'rgba(255,255,255,1)');
  pulse.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = pulse;
  g.fillRect(150, 0, 106, 4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

export function buildFrame(r, { small = false, hull = null } = {}) {
  const group = new THREE.Group();
  group.name = 'gate-frame';
  group.scale.setScalar(r);
  const made = [];
  const own = (x) => (made.push(x), x);
  const segments = small ? 96 : 192;
  const rand = lcg(1138);
  const mesh = (list, material, parent = group, each = null) => {
    if (!list.length) return null;
    const m = new THREE.Mesh(own(merge(list, each)), material);
    parent.add(m);
    return m;
  };

  // the plating: the map's plates where it has them, `per` of them to a unit
  // of the mesh's own uv (round the ring that is a gate radius, 22 plates of
  // it: the ship is a hundredth of one, so each plate is a few ships across)
  const plated = (colour, metal, per) => {
    const m = hull ? hull(colour, { repeat: per, metal }) : new THREE.MeshStandardMaterial({ color: colour, roughness: 0.62, metalness: metal });
    for (const key of ['map', 'normalMap', 'roughnessMap']) m[key] && own(m[key]);
    return own(m);
  };
  const outline = ringOutline();
  const round = Math.round(TAU * ((RING.inner + RING.outer) / 2));
  // the ring's plating, with the mouth's light and its own ports painted on it
  const light = own(lightTexture(outline, small));
  const hullMat = plated(HULL, 0.4, 22);
  Object.assign(hullMat, { emissiveMap: light, emissiveIntensity: 1.6 });
  hullMat.emissive.set('#ffffff');
  // the pods and the bare spine: the same plating, their own ports and no more light than those leave
  const ports = own(portsTexture(small));
  ports.repeat.set(1, 5);
  const podMat = plated(HULL, 0.4, 22);
  Object.assign(podMat, { emissiveMap: ports, emissiveIntensity: 2.6 });
  podMat.emissive.set('#ffffff');
  // the ring that turns close about the mouth is all in its light
  const litMat = plated(HULL, 0.4, 22);
  litMat.emissive.setRGB(0.2, 0.26, 0.36);
  // the works: each block's faces their own 0 … 1 of plate, and the whole
  // block lit as the plate it stands on (a second uv, onto the ring's light)
  const worksLight = own(light.clone());
  worksLight.channel = 1;
  worksLight.needsUpdate = true;
  const worksMat = plated(WORKS, 0.5, 1);
  Object.assign(worksMat, { emissiveMap: worksLight, emissiveIntensity: 1.3 });
  worksMat.emissive.set('#ffffff');
  const tmp = new THREE.Vector3();
  const onLight = (g) => {
    g.computeBoundingBox();
    g.boundingBox.getCenter(tmp);
    const u = (Math.atan2(tmp.z, tmp.x) / TAU) * round;
    const v = alongOutline(outline, [Math.hypot(tmp.x, tmp.z), tmp.y]);
    const uv = new Float32Array(g.attributes.position.count * 2);
    for (let i = 0; i < uv.length; i += 2) [uv[i], uv[i + 1]] = [u, v];
    g.setAttribute('uv1', new THREE.BufferAttribute(uv, 2));
  };
  const darkMat = plated(DARK, 0.6, 2);
  darkMat.side = THREE.DoubleSide; // (a rib is a plate, seen from both sides)
  const glow = (rgb, k = 1) => own(new THREE.MeshBasicMaterial({ color: new THREE.Color(...rgb).multiplyScalar(k), toneMapped: false, side: THREE.DoubleSide }));
  const run = own(runTexture());
  const trenchMat = glow([1.5, 1.75, 2.1]);
  trenchMat.map = run;
  const blueMat = glow(BLUE, 1.25);
  const burnMat = glow(BLUE, 1.7); // (a nozzle's fire: its strength breathes, below)
  const redMat = glow([2.5, 0.42, 0.3]);
  const lampMat = glow([2.1, 2.0, 1.8]);

  const built = [GAP.to, GAP.from + TAU]; // the finished ring: all of it but the gap
  const gap = [GAP.from, GAP.to];
  const { inner: a, outer: b, trench } = RING;

  // the ring's skin
  group.add(new THREE.Mesh(own(sweep(outline, segments, { round, arc: built })), hullMat));

  // its lights: the lamps down the trench, and one line of the gate's blue
  // round the inner face (the terraces carry lamps, below: a station's lights
  // are small and white, and blue is kept for what burns)
  const line = (x0, y0, x1, y1) =>
    sweep(
      [
        [x0, y0],
        [x1, y1],
      ],
      segments,
      { closed: false, round, arc: built },
    );
  const lift = 0.0012;
  group.add(new THREE.Mesh(own(line(b - trench.deep + lift, trench.at - trench.half * 0.5, b - trench.deep + lift, trench.at + trench.half * 0.5)), trenchMat));
  const blues = [line(a - lift, -0.05, a - lift, -0.064)];

  // ── the unfinished stretch: the skin's cut ends closed, then ribs, girders and the bare spine ──
  const mid = (a + b) / 2;
  const points = (scaleX = 1, scaleY = 1) => outline.map(([x, y]) => new THREE.Vector2(mid + (x - mid) * scaleX, y * scaleY));
  const dark = [];
  for (const end of gap) dark.push(at(new THREE.ShapeGeometry(new THREE.Shape(points())), end));
  // (a rib: the section as a frame, a hand's breadth thick, its middle cut out)
  const rib = new THREE.Shape(points());
  rib.holes.push(new THREE.Path(points(0.86, 0.62).reverse()));
  for (let i = 1; i <= GAP.ribs; i++) {
    const angle = GAP.from + (i / (GAP.ribs + 1)) * (GAP.to - GAP.from);
    dark.push(at(new THREE.ExtrudeGeometry(rib, { depth: 0.007, bevelEnabled: false, curveSegments: 1 }).translate(0, 0, -0.0035), angle));
  }
  // (girders along the section's corners, from one cut end to the other)
  const half = Math.round(segments / 2);
  outline.forEach(([x, y], i) => {
    if (i % 2 === 0) dark.push(sweep(square(mid + (x - mid) * 0.985, y * 0.97, 0.004), half, { round, arc: gap }));
  });
  mesh(dark, darkMat);
  // (the spine every rib hangs on: the one part of this stretch that was plated)
  group.add(new THREE.Mesh(own(sweep(square(mid, -0.04, 0.03), half, { round, arc: gap })), podMat));

  // ── the works on its faces: blocks of machinery, turrets, the tower ──
  const works = [];
  const lamps = [];
  const reds = [];
  const n = small ? 170 : 460;
  for (let i = 0; i < n; i++) {
    const angle = rand() * TAU;
    // (more on the front: it is the face you come at)
    const [lo, hi, base, side] = SHELVES[Math.floor(rand() < 0.7 ? rand() * TERRACES.length : TERRACES.length + rand() * (SHELVES.length - TERRACES.length))];
    const w = Math.min((hi - lo) * 0.8, 0.008 + rand() ** 2 * 0.04);
    const tall = 0.003 + rand() ** 2 * 0.016;
    const size = [w, tall, 0.012 + rand() ** 2 * 0.09];
    const radius = lo + 0.008 + w / 2 + rand() * (hi - lo - w - 0.012);
    if (inGap(angle)) continue;
    works.push(boxAt(radius, angle, size, side * (base + tall / 2)));
  }
  // (and on its outer wall, either side of the trench: lower, longer, laid along it)
  for (let i = 0, wallWorks = small ? 60 : 170; i < wallWorks; i++) {
    const angle = rand() * TAU;
    const [lo, hi] = WALLS[Math.floor(rand() * WALLS.length)];
    const tall = Math.min((hi - lo) * 0.6, 0.012 + rand() ** 2 * 0.05);
    const proud = 0.003 + rand() ** 2 * 0.012;
    const y = lo + 0.006 + tall / 2 + rand() * (hi - lo - tall - 0.012);
    if (inGap(angle)) continue;
    works.push(boxAt(b + proud / 2, angle, [proud, tall, 0.02 + rand() ** 2 * 0.12], y));
  }
  // ribs down the terraces and the throat from the rim to the mouth, cutting
  // the front into sectors, and a lamp where each crosses a terrace's lip
  const last = TERRACES.at(-1);
  const slope = Math.atan2(last.y - RING.lip, last.in - a);
  const throat = Math.hypot(last.in - a, last.y - RING.lip);
  for (const angle of spotsOf(small ? 16 : 32, TAU / 64)) {
    if (inGap(angle)) continue;
    for (const t of TERRACES) {
      works.push(boxAt((t.in + t.out) / 2, angle, [t.out - t.in, 0.007, 0.008], t.y + 0.0035));
      lamps.push(boxAt(t.in + 0.004, angle, [0.0035, 0.003, 0.0035], t.y + 0.0085));
    }
    // (a rib laid down the throat's slope)
    works.push(at(new THREE.BoxGeometry(throat, 0.006, 0.007).rotateZ(slope).translate((a + last.in) / 2, (RING.lip + last.y) / 2 + 0.003, 0), angle));
  }
  // turrets round the top terrace: a drum and its barrels, laid along the ring
  const top = TERRACES[0];
  for (const angle of spotsOf(small ? 12 : 24, TAU / 48)) {
    if (inGap(angle)) continue;
    works.push(at(new THREE.CylinderGeometry(0.009, 0.011, 0.01, 8, 1).translate(top.out - 0.02, top.y + 0.005, 0), angle));
    works.push(boxAt(top.out - 0.02, angle, [0.004, 0.003, 0.03], top.y + 0.0075));
  }
  // the command tower: stepped blocks up to a bridge wide across the top, two globes on it
  for (const block of TOWER.blocks) works.push(boxAt(TOWER.radius, TOWER.at, block.size, top.y + block.off));
  const bridge = TOWER.blocks.at(-1);
  const globes = [];
  for (const side of [-1, 1]) {
    globes.push(at(new THREE.SphereGeometry(TOWER.globe.radius, 12, 8).translate(TOWER.radius, top.y + TOWER.globe.off, side * TOWER.globe.apart), TOWER.at));
    reds.push(at(new THREE.BoxGeometry(0.005, 0.005, 0.005).translate(TOWER.radius, top.y + bridge.off + 0.005, side * (bridge.size[2] / 2 + 0.003)), TOWER.at));
  }
  // (the bridge's windows: a line of light across the side that looks down the terraces)
  lamps.push(at(new THREE.BoxGeometry(0.002, 0.005, bridge.size[2] * 0.86).translate(TOWER.radius - bridge.size[0] / 2 - 0.001, top.y + bridge.off + 0.001, 0), TOWER.at));
  mesh(globes, podMat);

  // ── the field projectors: a tower on the inner terrace, its muzzle turned in at the mouth and lit ──
  const stand = TERRACES[1];
  for (const angle of spotsOf(EMITTER.count, EMITTER.phase)) {
    if (inGap(angle)) continue;
    const y = stand.y;
    works.push(boxAt(EMITTER.radius, angle, [0.05, EMITTER.tall * 0.5, 0.05], y + EMITTER.tall * 0.25));
    works.push(boxAt(EMITTER.radius - 0.004, angle, [0.03, EMITTER.tall * 0.5, 0.028], y + EMITTER.tall * 0.75));
    // from its head (in the section's plane) straight at the middle
    const head = [EMITTER.radius - 0.022, y + EMITTER.tall * 0.8];
    const far = Math.hypot(...head);
    const [dx, dy] = [-head[0] / far, -head[1] / far];
    const turn = Math.atan2(-dx, dy); // (the turn that lays a cylinder's own axis, y, along the way it points)
    works.push(at(new THREE.CylinderGeometry(0.005, 0.011, 0.04, 6, 1).rotateZ(turn).translate(head[0] + dx * 0.012, head[1] + dy * 0.012, 0), angle));
    blues.push(at(new THREE.OctahedronGeometry(0.008, 1).translate(head[0] + dx * 0.036, head[1] + dy * 0.036, 0), angle));
  }
  mesh(blues, blueMat);

  // ── the hyperdrive nacelles: a pod on a pylon, its nozzle burning aft ──
  const pods = [];
  const burns = [];
  // (a lathe faces out when its profile climbs: the plan's runs from the nose back)
  const pod = podOutline()
    .reverse()
    .map(([x, y]) => new THREE.Vector2(x, y));
  const c = nacelleAt();
  const ny = NACELLE.at;
  const sides = small ? 12 : 24;
  for (const angle of spotsOf(NACELLE.count)) {
    // (the anchor was built even where the pod never was: a heavy block on the wall, and the pylon out of it)
    works.push(boxAt(b + 0.012, angle, [0.05, 0.2, 0.15], ny));
    works.push(boxAt(b + 0.02, angle, [0.04, 0.12, 0.2], ny));
    works.push(boxAt((b + c) / 2 - 0.008, angle, [c - b + 0.03, 0.09, 0.04], ny));
    if (inGap(angle)) continue;
    pods.push(at(new THREE.LatheGeometry(pod, sides).translate(c, ny, 0), angle));
    // a collar round its waist and a band behind its nose, a shade down
    for (const [y, tall] of [
      [0.02, 0.045],
      [NACELLE.long * 0.27, 0.016],
      [-NACELLE.long * 0.2, 0.012],
    ]) {
      works.push(at(new THREE.CylinderGeometry(NACELLE.radius * 1.06, NACELLE.radius * 1.06, tall, sides, 1, true).translate(c, ny + y, 0), angle));
    }
    burns.push(at(new THREE.CircleGeometry(NACELLE.flare * 0.64, 20).rotateX(Math.PI / 2).translate(c, ny - NACELLE.long * 0.45, 0), angle));
    reds.push(boxAt(c + NACELLE.radius, angle, [0.004, 0.006, 0.006], ny + NACELLE.long * 0.22));
    lamps.push(boxAt(c + NACELLE.radius, angle, [0.004, 0.006, 0.006], ny - NACELLE.long * 0.28));
  }
  mesh(pods, podMat);
  mesh(works, worksMat, group, onLight);
  mesh(burns, burnMat);
  mesh(reds, redMat);
  mesh(lamps, lampMat);

  // ── the ring that turns close about the mouth, and its spines ──
  const turning = new THREE.Group();
  turning.name = 'gate-collimator';
  group.add(turning);
  const k = COLLIMATOR;
  const [ka, kb, kd] = [k.radius - k.wide / 2, k.radius + k.wide / 2, k.deep / 2];
  const band = [
    [ka, -kd],
    [kb, -kd],
    [kb, kd],
    [ka, kd],
  ];
  turning.add(new THREE.Mesh(own(sweep(band, segments, { round: Math.round(TAU * k.radius) })), litMat));
  const spines = [];
  const tips = [];
  for (const angle of spotsOf(k.spines)) {
    // a spine: four-sided, wide at the ring and narrow at its tip, pointing in; and the block it's bolted through
    spines.push(at(new THREE.CylinderGeometry(0.003, 0.01, k.long, 4, 1).rotateZ(Math.PI / 2).translate(ka - k.long / 2, 0, 0), angle));
    spines.push(boxAt(k.radius, angle, [k.wide * 1.5, k.deep * 1.35, 0.03]));
    tips.push(at(new THREE.OctahedronGeometry(0.006, 0).translate(ka - k.long, 0, 0), angle));
  }
  mesh(spines, darkMat, turning);
  mesh(tips, blueMat, turning);


  const hot = new THREE.Color(...BLUE);
  return {
    group,
    update(t) {
      turning.rotation.y = t * k.turn;
      run.offset.x = -t * 0.22;
      // the nozzles' fire: steady, with a flutter on it
      burnMat.color.copy(hot).multiplyScalar(1.55 + 0.2 * Math.sin(t * 7.3) + 0.12 * Math.sin(t * 17.1));
    },
    dispose() {
      for (const x of made) x.dispose();
    },
  };
}
