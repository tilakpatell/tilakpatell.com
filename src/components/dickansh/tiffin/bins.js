// What a station cooks with, set out on its worktop in 3D as a
// counter-service cooking game has its topping bar, all the time (seen from
// across the kitchen, not only while you're at it): a steel pan of each
// (the stove's ingredients, the tawa's toppings) set in a grid in front to
// the cook's left (./spots.js binsAt, binGrid: smaller when there are
// many), rims flush, as a restaurant's make-line
// has them, heaped with the thing itself drawn big, bright and outlined,
// each its own shape (./binlooks.js): the heap drawn once, from where the
// station's eye sees it, into a picture laid over its pan's mouth
// (./binshot.js), so from the station it looks just as the heap in 3D, yet
// it's sharp and costs one quad;
// its picture on a tag on the bin's
// front (./hud/foodtag.jsx). You take some with the pointer or a finger and
// carry it; where it's let go is ./worksets.js's to say (the pan, the
// board), anywhere else and it goes back. A topping that's on wears a green
// tick. Each station has its own set.
//
// createBins(food, { shadows, ink, renderer, lamp }) → { show(at | null), update(dt), pick(ray) → id | null,
//   lift(id | null) (the one under the pointer, up a little), hold(id) → bool,
//   carry(ray, near) → the point it's carried to, drop() → the id let go,
//   hop(id), where(id, out) → its pan's place in the world or null, dispose() }

import * as THREE from 'three';
import { LAMP, binLamp } from './lamp';
import { D, FILL, FULL, H, LOOKS, SMALL, THIN, W, WALL, bedOf, heightOf, outlineGeo, pieceGeo } from './binlooks';
import { metal, paint as canvasPaint, rng } from './foodkit';
import { binGrid, binsAt, frameOf } from './spots';
import { paintTag, tagCanvas } from './hud/foodtag';
import { shootBins } from './binshot';
import { GLOSSY } from './binskins';
import { CORNER, holeOf, insetAt, panGeo } from './binpan';
import SETTLED from './binsettle.json';
import { TOPPINGS } from './menu';
import { INGREDIENTS } from './stations/stove';

const GAP = [0.014, 0.03]; // between bins in a row, and between the rows (a back bin's tag seen over the front one)
const LINE = 0.0013; // the outline's width
const TAG = [0.046, 0.05, 0.09]; // a bin's tag across, as it's seen (whatever the bins' scale), and the least and most in a bin's own size: big enough to know it by from the cook's place
const CARRY = 0.1; // how high what you carry goes over the worktop
const PIC = { back: 0.035, side: 0.012, lift: 0.001 }; // a bin's picture's quad: how far past the back rim and the sides it reaches, how far over the rim
const RIM = 0.002; // the rail's top over a pan's rim
const CELL = 0.002; // a bin's floor in cells this wide, each with how high what's on it stands
const GX = Math.ceil((W - 2 * WALL) / CELL);
const GZ = Math.ceil((D - 2 * WALL) / CELL);
const TRIES = 12; // places a piece might land, the lowest taken: poured, it settles in the gaps

// a bed's grain, near white so its colour shows through: a powder's fine specks, a bed's coarser
// bits, a pool's soft sheen
const GRAIN = {
  powder: { n: 9000, s: [0.5, 1.6], v: [150, 255] },
  bed: { n: 2600, s: [1, 4], v: [120, 255] },
  wet: { n: 90, s: [8, 30], v: [225, 255] },
};
function grainTex(kind) {
  const o = GRAIN[kind];
  return canvasPaint(
    256,
    256,
    (g, w, h) => {
      const r = rng(kind.length * 17);
      g.fillStyle = '#ececec';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < o.n; i++) {
        const v = Math.round(o.v[0] + r() * (o.v[1] - o.v[0]));
        const s = o.s[0] + r() * r() * (o.s[1] - o.s[0]);
        const [x, y] = [r() * w, r() * h];
        g.fillStyle = `rgba(${v},${v},${v},${kind === 'wet' ? 0.25 : 0.4 + r() * 0.5})`;
        g.beginPath();
        g.ellipse(x, y, s, s * (0.5 + r() * 0.5), r() * 3, 0, Math.PI * 2);
        g.fill();
      }
    },
    { repeat: true },
  );
}

function canvasTex(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// toon (the default, the owner's pick): each piece's painted detail lit in a cartoon's four flat
// steps. toon: false is the soft look, each piece darker toward its own edges as a real thing in
// a pile is; ink: the cartoon's chocolate outline round every piece and pan; shadows: the lamp's
export function createBins(food, { ink: inked = false, shadows = true, toon = true, renderer = null, lamp: shared = null } = {}) {
  const shoot = Boolean(renderer); // (each heap a picture of itself, ./binshot.js; without a renderer, its pieces)
  let shot = null;
  let pending = false; // (a set made, its heaps not drawn yet: they are once it's on its worktop, where it's seen from)
  const kit = food.kit;
  const root = new THREE.Group();
  root.name = 'tiffin-bins';
  let key = null;
  let bins = []; // { id, group, inner, tick, hop, up }
  let lifted = null;
  let held = null; // { id, group }
  let shade = 0; // (frames since the lamp's shadow was drawn)
  let lit = false;
  const own = []; // (what each set made for itself, let go with it)
  const v = new THREE.Vector3();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  // a lamp over the make-line, as a pass has one, so what's in a pan shades what's under it and
  // beside it: the shared one (./lamp.js), or one of its own. It stays in the scene from the first
  // time it's shown, dark while the bins aren't (a light come and gone would have every material
  // in the scene built again). It's this set's while it lights it (`lamp.userData.by`).
  const lamp = shared ?? binLamp({ shadows });
  const mid = new THREE.Vector3(); // (the bins' middle, where the lamp aims)
  let u0 = new THREE.Vector2(1, 0);

  // ── what's shared: the materials, the outline, a bin, a piece's parts ──
  const paint = (c, rough = 0.55) => kit.get(`mat:bin:${c}:${rough}`, () => new THREE.MeshStandardMaterial({ color: c, roughness: rough }));
  // (the soft edge: a piece's own colour darkened as its surface turns away from the eye)
  function edged(m) {
    if (inked) return m;
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\n  float facing = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);\n  diffuseColor.rgb *= mix(0.42, 1.0, pow(facing, 0.55));',
      );
    };
    m.customProgramCacheKey = () => 'bin-edge';
    return m;
  }
  // (a piece's colours are painted into it, ./binskins.js; each one's own a shade lighter or darker)
  // (toon: its light in four flat steps, a cartoon's, over the piece's painted detail)
  const steps = () =>
    kit.get('tex:bin-steps', () => {
      const t = new THREE.DataTexture(new Uint8Array([70, 70, 70, 255, 130, 130, 130, 255, 185, 185, 185, 255, 215, 215, 215, 255]), 4, 1);
      t.minFilter = t.magFilter = THREE.NearestFilter;
      t.needsUpdate = true;
      return t;
    });
  const cel = (k) => kit.get(`mat:bin-toon:${k}`, () => new THREE.MeshToonMaterial({ color: 0xffffff, vertexColors: true, gradientMap: steps() }));
  const white = toon ? cel('white') : kit.get(`mat:bin-white:${inked}`, () => edged(new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.62, clearcoat: 0.15, clearcoatRoughness: 0.5, sheen: 0.3, sheenRoughness: 0.7 })));
  const glossy = toon ? cel('glossy') : kit.get(`mat:bin-glossy:${inked}`, () => edged(new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12 })));
  // (a pool: glossy, its surface stirring a little under the light)
  const wet = (c) => kit.get(`mat:bin-wet:${c}`, () => new THREE.MeshPhysicalMaterial({ color: c, map: grain('wet'), bumpMap: grain('wet'), bumpScale: 0.6, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04 }));
  // (a heap: its grain, light and dark specks of itself, raised)
  const dry = (c, dome) => {
    const k = dome >= 0.012 ? 'powder' : 'bed';
    return kit.get(`mat:bin-dry:${c}:${k}`, () => new THREE.MeshStandardMaterial({ color: c, map: grain(k), bumpMap: grain(k), bumpScale: 2, roughness: 0.88 }));
  };
  // steel: the pans satin, darker as they go down (painted in, ./binpan.js); the rail they sit in brushed, a shade darker
  const brush = metal(kit, 'steel').roughnessMap;
  const steel = kit.get('mat:bin-steel', () => new THREE.MeshStandardMaterial({ color: 0xf2f4f7, vertexColors: true, metalness: 0.5, roughness: 0.3, shadowSide: THREE.DoubleSide }));
  const railSteel = kit.get('mat:bin-rail', () => new THREE.MeshStandardMaterial({ color: 0xc6ccd3, map: brush, metalness: 0.55, roughness: 0.38, roughnessMap: brush }));
  const ink = kit.get('mat:bin-ink', () => new THREE.MeshBasicMaterial({ color: 0x3b1d10, side: THREE.BackSide }));
  const geo = (name, make) => kit.get(`geo:bin:${name}`, make);
  const grain = (k) => kit.get(`tex:bin-grain:${k}`, () => grainTex(k));
  const pan = geo('pan', panGeo);
  const panInk = geo('pan-ink', () => outlineGeo(pan, LINE));
  // the rail the pans drop into, a block for each with its hole: set side by side they make one counter
  const rail = geo('rail', () => {
    const [cw, cd] = [W + GAP[0], D + GAP[1]];
    const s = new THREE.Shape([new THREE.Vector2(-cw / 2, -cd / 2), new THREE.Vector2(cw / 2, -cd / 2), new THREE.Vector2(cw / 2, cd / 2), new THREE.Vector2(-cw / 2, cd / 2)]);
    s.holes.push(holeOf(0.0002)); // (round the rim, just inside its rolled edge)
    return new THREE.ExtrudeGeometry(s, { depth: H + RIM, bevelEnabled: false, curveSegments: 3 }).rotateX(-Math.PI / 2);
  });
  const fillGeo = (dome, level = FILL) =>
    geo(`fill:${dome}:${level}`, () => {
      const g = new THREE.PlaneGeometry(W - 2 * WALL, D - 2 * WALL, 24, 18).rotateX(-Math.PI / 2);
      const p = g.attributes.position;
      const h = heightOf(dome, level);
      // (its edge drawn in to the wall where it stands, round the pan's round corners)
      const k = insetAt(level) + 0.0006;
      const [hw, hd, rc] = [W / 2 - WALL - k, D / 2 - WALL - k, Math.max(CORNER - k, 0.001)];
      for (let i = 0; i < p.count; i++) {
        let [x, z] = [Math.max(-hw, Math.min(hw, p.getX(i))), Math.max(-hd, Math.min(hd, p.getZ(i)))];
        const [ox, oz] = [Math.sign(x) * (hw - rc), Math.sign(z) * (hd - rc)];
        const far = Math.hypot(x - ox, z - oz);
        if (Math.abs(x) > hw - rc && Math.abs(z) > hd - rc && far > rc) [x, z] = [ox + ((x - ox) * rc) / far, oz + ((z - oz) * rc) / far];
        p.setXYZ(i, x, h(x, z), z);
      }
      g.computeVertexNormals();
      return g;
    });
  // a piece in its colours (one each slot, or one for a piece all of one colour), and its outline
  const parts = (maker, cols = [0xffffff]) => kit.get(`geo:bin-piece:${maker}:${cols.join(',')}`, () => ({ list: pieceGeo(maker, cols), dispose() { for (const x of this.list) x.geo.dispose(); } })).list;
  const partInk = (maker, i, w = LINE) => geo(`piece-ink:${maker}:${i}:${w}`, () => outlineGeo(parts(maker)[i].geo, w));
  // a piece's half-size across (x) and along (z), so it's set down whole inside the walls
  const extent = (maker) =>
    kit.get(`size:bin-piece:${maker}`, () => {
      const b = new THREE.Box3();
      for (const x of parts(maker)) b.union((x.geo.computeBoundingBox(), x.geo.boundingBox));
      return { x: Math.max(-b.min.x, b.max.x), z: Math.max(-b.min.z, b.max.z), box: b, dispose() {} };
    });

  // pieces strewn over a bin: an instanced draw for each part of each kind (and its outline behind)
  function strew(into, id, n0, handful = false, inking = inked, line = LINE) {
    const look = LOOKS[id] ?? { fill: { c: INGREDIENTS[id]?.colour ?? TOPPINGS[id]?.colour ?? 0xcccccc, dome: 0.012 }, parts: [] };
    const r = rng(n0 * 131 + id.length * 7);
    const h = bedOf(look);
    if (look.fill && !handful) into.add(new THREE.Mesh(fillGeo(look.fill.dome, look.fill.level), look.fill.wet ? wet(look.fill.c) : dry(look.fill.c, look.fill.dome)));
    // (a handful of a heap or a pool: a dollop of it, under a few of what's on it)
    if (look.fill && handful) {
      const blob = new THREE.Mesh(geo('blob', () => new THREE.SphereGeometry(0.04, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1).translate(0, FILL - 0.004, 0)), paint(look.fill.c));
      into.add(blob);
      if (inking) into.add(new THREE.Mesh(geo('blob-ink', () => outlineGeo(geo('blob', () => null), line * 1.6)), ink));
    }
    // what's in the bin so far, as a height over each cell: each piece lands on it, never through
    // what's there already, and then stands on it in turn
    const field = new Float32Array(GX * GZ);
    const cx = (i) => (i + 0.5) * CELL - (W - 2 * WALL) / 2;
    const cz = (j) => (j + 0.5) * CELL - (D - 2 * WALL) / 2;
    for (let j = 0; j < GZ; j++) for (let i = 0; i < GX; i++) field[j * GX + i] = h(cx(i), cz(j));
    // the cells under a piece's footprint (its box, a little in from the corners) at (px, pz), turned yaw:
    // with put, raise them to it; without, the highest of them
    const under = (b, px, pz, yaw, put) => {
      const [co, si] = [Math.cos(yaw), Math.sin(yaw)];
      const [mx, mz] = [(b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2];
      const [hx, hz] = [((b.max.x - b.min.x) / 2) * 0.85, ((b.max.z - b.min.z) / 2) * 0.85];
      const wx = px + mx * co + mz * si;
      const wz = pz - mx * si + mz * co;
      const rad = Math.hypot(hx, hz) + CELL;
      const ci = (x) => Math.round((x + (W - 2 * WALL) / 2) / CELL - 0.5);
      const cj = (z) => Math.round((z + (D - 2 * WALL) / 2) / CELL - 0.5);
      let top = -Infinity;
      for (let j = Math.max(0, cj(wz - rad)); j <= Math.min(GZ - 1, cj(wz + rad)); j++) {
        for (let i = Math.max(0, ci(wx - rad)); i <= Math.min(GX - 1, ci(wx + rad)); i++) {
          const [dx, dz] = [cx(i) - wx, cz(j) - wz];
          if (Math.abs(dx * co - dz * si) > hx + CELL / 2 || Math.abs(dx * si + dz * co) > hz + CELL / 2) continue;
          const k = j * GX + i;
          if (put != null) field[k] = Math.max(field[k], put);
          else top = Math.max(top, field[k]);
        }
      }
      if (top === -Infinity) top = h(px, pz);
      return top;
    };
    const baked = handful ? null : SETTLED.bins[id];
    look.parts.forEach(([maker, cols, n], pi) => {
      const e = extent(maker);
      const many = parts(maker).length > 1;
      // (a piece in several parts wears one of each colour; one all of a colour, any one of them)
      const variants = many ? [cols] : cols.map((x) => [x]);
      const at = []; // [matrix, variant]
      const settled = baked?.parts?.[pi];
      if (settled) {
        // where it came to rest, dropped in by the bake (scripts/tiffin-bins-bake.mjs)
        for (let i = 0; i < settled.length; i += 8) {
          const q = new THREE.Quaternion(settled[i + 3], settled[i + 4], settled[i + 5], settled[i + 6]).normalize();
          at.push([new THREE.Matrix4().compose(new THREE.Vector3(settled[i] * 1e-5, settled[i + 1] * 1e-5, settled[i + 2] * 1e-5), q, new THREE.Vector3(1, 1, 1)), settled[i + 7] % variants.length]);
        }
      } else {
        const all = n > 2 && Math.max(e.x, e.z) <= SMALL ? Math.round(n * FULL) : n;
        const count = handful ? Math.max(1, Math.ceil(all / 3)) : all;
        // (a long piece lies along the bin, near enough; a round one any way: each kept in by its own size)
        const long = Math.max(e.x, e.z) > 1.8 * Math.min(e.x, e.z);
        const reach = long ? e : { x: Math.max(e.x, e.z), z: Math.max(e.x, e.z) };
        const iw = Math.max(0.004, W - 2 * WALL - 2 * reach.x - 0.004);
        const id2 = Math.max(0.004, D - 2 * WALL - 2 * reach.z - 0.004);
        const thin = THIN.has(maker);
        const floats = look.fill?.wet; // (on a pool it floats, at its level)
        for (let i = 0; i < count; i++) {
          let best = null;
          for (let t = 0; t < (thin || floats ? 1 : TRIES); t++) {
            const px = (r() - 0.5) * iw;
            const pz = (r() - 0.5) * id2;
            const yaw = long ? (r() < 0.5 ? 0 : Math.PI) + (r() - 0.5) * 0.4 : r() * Math.PI * 2;
            const y = floats ? h(px, pz) : under(e.box, px, pz, yaw) - e.box.min.y - 0.0008;
            const lift = y - h(px, pz); // (how far up it'd sit off the bed itself: the least taken, so it fills in evenly over a heap)
            if (!best || lift < best.lift) best = { px, pz, yaw, y, lift };
          }
          const { px, pz, yaw, y } = best;
          // (heaped over the rim a little, never into a tower)
          const shown = floats || y + e.box.max.y < H + 0.045;
          if (shown && !thin && !floats) under(e.box, px, pz, yaw, y + e.box.max.y);
          const tilt = thin ? 0.3 : floats ? 0 : 0.1;
          const m = new THREE.Matrix4().compose(new THREE.Vector3(px, y, pz), new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * tilt, yaw, (r() - 0.5) * tilt)), new THREE.Vector3().setScalar(shown ? 1 : 0));
          at.push([m, Math.floor(r() * variants.length)]);
        }
      }
      variants.forEach((vcols, v) => {
        const mine = at.filter((a) => a[1] === v).map((a) => a[0]);
        if (!mine.length) return;
        parts(maker, vcols).forEach((part, slot) => {
          const im = kit.keep(new THREE.InstancedMesh(part.geo, GLOSSY.has(maker) ? glossy : white, mine.length));
          const c = new THREE.Color();
          mine.forEach((m, i) => {
            im.setMatrixAt(i, m);
            im.setColorAt(i, c.setScalar(0.86 + r() * 0.14));
          });
          im.castShadow = im.receiveShadow = true;
          own.push(im);
          into.add(im);
          if (inking && !THIN.has(maker)) {
            const out = kit.keep(new THREE.InstancedMesh(partInk(maker, slot, line), ink, mine.length));
            mine.forEach((m, i) => out.setMatrixAt(i, m));
            own.push(out);
            into.add(out);
          }
        });
      });
    });
  }

  // a bin: its walls and floor, what's in it, its tag
  function bin(id, n, look = id, scale = 1) {
    const tagSize = Math.min(TAG[2], Math.max(TAG[1], TAG[0] / scale));
    const g = new THREE.Group();
    g.userData.bin = id;
    const inner = new THREE.Group();
    g.add(inner);
    // (its block of the rail and its pan are drawn with every other bin's, one draw each: show)
    if (inked) inner.add(new THREE.Mesh(panInk, ink));
    let heap = null;
    let pic = null;
    if (!shoot) strew(inner, look, n);
    else {
      // (its heap, outlined, drawn into the set's picture once they're all made: the picture laid in the pan)
      heap = new THREE.Group();
      // (its outline as wide on the screen however small the bins are drawn, so it stays a line)
      strew(heap, look, n, false, true, Math.round((LINE * 0.95 * 1e5) / scale) / 1e5);
      // (laid over the pan's mouth, reaching on past its back rim and a little past its sides for
      // what's heaped over the rim, as the eye sees it past there; ./binshot.js paints it)
      const [hw, hd] = [W / 2 - WALL + PIC.side, D / 2 - WALL];
      const corners = [[-hw, -hd - PIC.back], [hw, -hd - PIC.back], [-hw, hd], [hw, hd]].map(([x, z]) => new THREE.Vector3(x, H + PIC.lift, z));
      const quad = new THREE.BufferGeometry().setFromPoints(corners);
      quad.setIndex([0, 2, 1, 2, 3, 1]);
      quad.setAttribute('uv', new THREE.Float32BufferAttribute(8, 2));
      quad.computeVertexNormals();
      pic = new THREE.Mesh(quad, null);
      pic.userData.corners = corners;
      pic.raycast = () => {}; // (picked by its pan, below: the quad reaches over its neighbours' rims)
      pic.visible = false;
      own.push(quad);
      inner.add(pic);
    }
    // its picture on a tag on its front: the blank tag at once (so its
    // material never changes once drawn), the picture painted into it as the
    // svg comes in, and asked for again if it doesn't
    const face = tagCanvas(256);
    const map = canvasTex(face);
    const mat = new THREE.SpriteMaterial({ map, transparent: true });
    own.push(mat, map);
    const tag = new THREE.Sprite(mat);
    tag.scale.setScalar(tagSize);
    tag.position.set(0, H + tagSize * 0.32, D / 2 + 0.006);
    tag.renderOrder = 2;
    g.add(tag);
    const colour = INGREDIENTS[look]?.colour ?? TOPPINGS[look]?.colour;
    const paint = (tries) =>
      paintTag(look, colour, face).then((drawn) => {
        if (!own.includes(mat)) return;
        if (drawn) map.needsUpdate = true;
        else if (tries > 0) setTimeout(() => paint(tries - 1), 400);
      });
    paint(3);
    // the tick it wears while it's on
    const tick = new THREE.Sprite(kit.get('mat:bin-tick', () => new THREE.SpriteMaterial({ map: canvasTex(tickCanvas()) })));
    tick.scale.setScalar(tagSize * 0.45);
    tick.position.set(tagSize * 0.42, H + tagSize * 0.7, D / 2 + 0.008);
    tick.renderOrder = 3;
    tick.visible = false;
    g.add(tick);
    return { id, look, group: g, inner, tick, hop: 0, up: 0, heap, pic };
  }

  // every bin's block of the rail, and every bin's pan, one instanced draw each (a bin
  // their instance: its pan follows its hop)
  let rails = null;
  let pans = null;
  const m4 = new THREE.Matrix4();
  const panAt = (b, i) => {
    m4.makeTranslation(0, b.inner.position.y, 0).premultiply(b.group.matrix);
    pans.setMatrixAt(i, m4);
  };

  // every heap of the set drawn into one picture from the cook's eye (in the world: [x, y, z]; straight
  // down without one), each laid over its pan; then their pieces let go (their shapes kept, for a handful)
  const paintHeaps = (eye) => {
    pending = false;
    const dir = new THREE.Vector3();
    shot = shootBins(
      renderer,
      bins.map((b) => {
        const { corners } = b.pic.userData;
        if (eye) {
          b.group.updateWorldMatrix(true, false);
          b.group.worldToLocal(dir.set(...eye));
          dir.multiplyScalar(-1).add(v.set(0, H, -PIC.back / 2)).normalize();
        } else dir.set(0, -1, 0);
        return { group: b.heap, corners, dir: dir.clone() };
      }),
      { tile: bins.length > 12 ? 320 : 448 },
    );
    // (cut out where there's no heap, its edge smoothed where the frame is multisampled)
    const mat = new THREE.MeshBasicMaterial({ map: shot.texture, alphaTest: 0.5, alphaToCoverage: true });
    own.push(mat);
    bins.forEach((b, i) => {
      const uv = b.pic.geometry.attributes.uv;
      shot.uvs[i].forEach(([x, y], k) => uv.setXY(k, x, y));
      uv.needsUpdate = true;
      b.pic.material = mat;
      b.pic.visible = true;
      b.heap.traverse((o) => {
        if (!o.isMesh) return;
        o.geometry.dispose(); // (off the graphics chip; sent again if a handful is ever drawn with it)
        if (!o.isInstancedMesh) return;
        own.splice(own.indexOf(o), 1);
        kit.release(o);
      });
      b.heap = null;
    });
  };

  const clear = () => {
    api.drop(null);
    for (const b of bins) b.group.removeFromParent();
    rails?.removeFromParent();
    pans?.removeFromParent();
    rails = pans = null;
    for (const x of own) kit.release(x);
    own.length = 0;
    shot?.dispose();
    shot = null;
    pending = false;
    bins = [];
  };

  const api = {
    group: root,
    // at: { kind, anchor (the station's worktop), items ([{ id, look }]: a pan of each, in order),
    //   picked (the ids that are on: a green tick), lit (you're at it: the lamp over them) }
    show(at) {
      if (!at?.items?.length) {
        if (key) {
          clear();
          root.removeFromParent();
          key = null;
          if (lamp.userData.by === api) lamp.intensity = 0;
          lit = false;
        }
        return;
      }
      const next = `${at.kind}:${at.items.map((o) => `${o.id}=${o.look}`).join(',')}`;
      if (next !== key) {
        clear();
        key = next;
        const f = frameOf(at.kind);
        const u = new THREE.Vector2(...f.u);
        const l = new THREE.Vector2(...f.l);
        const home = binsAt(at.kind);
        const n = at.items.length;
        const { cols, rows, scale } = binGrid(n);
        at.items.forEach((o, i) => {
          const row = Math.floor(i / cols); // (the front row first)
          const inRow = row < rows - 1 ? cols : n - cols * (rows - 1);
          const col = i % cols;
          const side = home.l + (col - (inRow - 1) / 2) * (W + GAP[0]) * scale;
          const along = home.u - row * (D + GAP[1]) * scale;
          const b = bin(o.id, i + 1, o.look, scale);
          b.group.position.set(u.x * along + l.x * side, 0, u.y * along + l.y * side);
          b.group.rotation.y = f.yaw;
          b.group.scale.setScalar(scale);
          root.add(b.group);
          bins.push(b);
        });
        rails = kit.keep(new THREE.InstancedMesh(rail, railSteel, n));
        pans = kit.keep(new THREE.InstancedMesh(pan, steel, n));
        own.push(rails, pans);
        bins.forEach((b, i) => {
          b.group.updateMatrix();
          rails.setMatrixAt(i, b.group.matrix);
          panAt(b, i);
        });
        for (const m of [rails, pans]) {
          m.castShadow = m.receiveShadow = true;
          m.userData.bins = bins.map((b) => b.id);
          m.computeBoundingSphere();
          root.add(m);
        }
        pending = shoot;
        // (the lamp over their middle, a little behind them: their shadows fall toward the cook)
        mid.set(0, 0, 0);
        for (const b of bins) mid.add(b.group.position);
        mid.divideScalar(bins.length || 1);
        u0 = u;
        if (lamp.userData.by === api) lamp.userData.by = null; // (aimed again below)
        shade = LAMP.every;
      }
      if (root.parent !== at.anchor) at.anchor.add(root);
      if (pending) paintHeaps(at.eye);
      if (at.lit && lamp.userData.by !== api) {
        if (lamp.parent !== at.anchor) at.anchor.add(lamp, lamp.target);
        lamp.target.position.copy(mid);
        lamp.position.set(mid.x - u0.x * LAMP.back, LAMP.high, mid.z - u0.y * LAMP.back);
        lamp.userData.by = api;
        shade = LAMP.every;
      }
      if (at.lit) lamp.intensity = LAMP.power;
      else if (lamp.userData.by === api) {
        lamp.intensity = 0;
        lamp.userData.by = null;
      }
      // (its shadow drawn when a pan moves and every few frames besides, not every frame: the
      // pans' pieces are most of what it draws, and they're still)
      if (at.lit && !lit) shade = LAMP.every;
      lit = Boolean(at.lit && shadows);
      const on = at.picked ?? new Set();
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
      let moved = Boolean(held);
      for (const [i, b] of bins.entries()) {
        b.hop = Math.max(0, b.hop - dt * 3);
        b.up += ((b.id === lifted || b.id === held?.id ? 1 : 0) - b.up) * (1 - Math.exp(-dt * 12));
        const y = Math.sin(b.hop * Math.PI) * 0.03 + b.up * 0.01;
        if (Math.abs(y - b.inner.position.y) < 1e-5) continue;
        moved = true;
        b.inner.position.y = y;
        panAt(b, i);
        pans.instanceMatrix.needsUpdate = true;
      }
      shade = moved ? LAMP.every : shade + 1;
      if (lit && shade >= LAMP.every) {
        lamp.shadow.needsUpdate = true;
        shade = 0;
      }
    },
    pick(ray) {
      if (!bins.length || !root.parent) return null;
      for (const h of ray.intersectObject(root, true)) {
        if (h.object.userData.bins) return h.object.userData.bins[h.instanceId];
        let o = h.object;
        while (o && o.userData.bin == null) o = o.parent;
        if (o) return o.userData.bin;
      }
      return null;
    },
    // where a bin's pan stands, in the world (into `out`), or null (the first day's pointer, ./pointer.js)
    where(id, out) {
      const b = bins.find((x) => x.id === id);
      return b && root.parent ? b.group.getWorldPosition(out) : null;
    },
    // take a handful from a bin: some of what's in it, to carry
    hold(id) {
      const b = bins.find((x) => x.id === id);
      if (!b) return false;
      api.drop(null);
      const g = new THREE.Group();
      strew(g, b.look, 99, true);
      // (a scoop of it: the bin's contents, without the bin, smaller)
      g.scale.setScalar(0.6);
      g.position.copy(b.group.position);
      g.position.y = CARRY;
      g.rotation.y = b.group.rotation.y;
      root.add(g);
      held = { id, group: g };
      return true;
    },
    // the point over the worktop it's carried to (in the station's frame), or null
    carry(ray, near = () => false) {
      if (!held || !root.parent) return null;
      root.parent.getWorldPosition(v);
      plane.constant = -(v.y + CARRY);
      if (!ray.ray.intersectPlane(plane, v)) return null;
      root.worldToLocal(v);
      held.group.position.set(v.x, CARRY, v.z);
      held.group.scale.setScalar(near(v.x, v.z) ? 0.72 : 0.6);
      return { x: v.x, z: v.z };
    },
    // let go: the id of what was held (where it lands is the caller's to say)
    drop() {
      if (!held) return null;
      const id = held.id;
      held.group.removeFromParent();
      held = null;
      return id;
    },
    dispose() {
      clear();
      root.removeFromParent();
      if (lamp.userData.by === api) lamp.intensity = 0;
      if (shared) return;
      lamp.removeFromParent();
      lamp.target.removeFromParent();
      lamp.dispose();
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
