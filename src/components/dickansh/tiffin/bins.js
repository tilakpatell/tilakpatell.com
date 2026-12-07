// What a station's cook works with, set out on its worktop in 3D as a
// counter-service cooking game has its topping bar: when a step's choices
// are things to cook with (./cues.js onShelf: the stove's ingredients, the
// tawa's toppings), a steel pan of each is set into a rail in front of the
// pan, in a row or two, rims flush, as a restaurant's make-line has them,
// heaped with the thing itself drawn big, bright and outlined,
// each its own shape (./binlooks.js), its picture on a tag on the bin's
// front (./hud/foodtag.jsx). You take some with the pointer or a finger and
// drag it onto the pan; let go over it and the step takes it (./run.js),
// anywhere else and it goes back. A topping that's on wears a green tick.
// The keys 1–9 take them too, in order, the back row first.
//
// createBins(food, { shadows, ink }) → { show(at | null), update(dt), pick(ray) → id | null,
//   lift(id | null) (the one under the pointer, up a little), hold(id) → bool,
//   carry(ray) → over the pan?, drop(ray) → the id let go over the pan, or null,
//   hop(id), dispose() }
//   at: { kind, anchor (the station's worktop, ./house.js anchors), controls }

import * as THREE from 'three';
import { D, FILL, FULL, H, LOOKS, SMALL, THIN, W, WALL, bedOf, heightOf, outlineGeo, pieceGeo } from './binlooks';
import { metal, paint as canvasPaint, rng } from './foodkit';
import { STATIONS } from './plan';
import { onShelf } from './cues';
import { paintTag, tagCanvas } from './hud/foodtag';
import { GLOSSY } from './binskins';
import { CORNER, holeOf, insetAt, panGeo } from './binpan';
import SETTLED from './binsettle.json';
import { TOPPINGS } from './menu';
import { INGREDIENTS } from './stations/stove';

const GAP = [0.014, 0.03]; // between bins in a row, and between the rows (a back bin's tag seen over the front one)
const COLS = 5;
const NEAR = 0.48; // metres out from the work's middle to the front row's middle
const LEFT = 0.1; // the bar sits to the cook's left, clear of the HUD's tickets down the right
const LINE = 0.0013; // the outline's width
const PAN = { tawa: 0.25, stove: 0.17 }; // where letting go puts it in
const CARRY = 0.1; // how high what you carry goes over the worktop
const LAMP = { power: 4, high: 0.85, back: 0.3, reach: 2.2, cone: 0.85 }; // the lamp over the bins: how bright, how high over them, how far behind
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
export function createBins(food, { ink: inked = false, shadows = true, toon = true } = {}) {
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
  // a lamp over the make-line, as a pass has one, so what's in a pan shades what's under it and
  // beside it. It stays in the scene from the first time it's shown, dark while the bins aren't
  // (a light come and gone would have every material in the scene built again)
  const lamp = new THREE.SpotLight(0xfff3e2, 0, LAMP.reach, LAMP.cone, 0.7, 1.2);
  lamp.castShadow = shadows;
  lamp.shadow.mapSize.set(1024, 1024);
  Object.assign(lamp.shadow, { bias: -0.0002, normalBias: 0.0012, radius: 2, autoUpdate: false });
  Object.assign(lamp.shadow.camera, { near: 0.3, far: LAMP.reach });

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
    return new THREE.ExtrudeGeometry(s, { depth: H + RIM, bevelEnabled: false, curveSegments: 6 }).rotateX(-Math.PI / 2);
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
  const partInk = (maker, i) => geo(`piece-ink:${maker}:${i}`, () => outlineGeo(parts(maker)[i].geo, LINE));
  // a piece's half-size across (x) and along (z), so it's set down whole inside the walls
  const extent = (maker) =>
    kit.get(`size:bin-piece:${maker}`, () => {
      const b = new THREE.Box3();
      for (const x of parts(maker)) b.union((x.geo.computeBoundingBox(), x.geo.boundingBox));
      return { x: Math.max(-b.min.x, b.max.x), z: Math.max(-b.min.z, b.max.z), box: b, dispose() {} };
    });

  // pieces strewn over a bin: an instanced draw for each part of each kind (and its outline behind)
  function strew(into, id, n0, handful = false) {
    const look = LOOKS[id] ?? { fill: { c: INGREDIENTS[id]?.colour ?? TOPPINGS[id]?.colour ?? 0xcccccc, dome: 0.012 }, parts: [] };
    const r = rng(n0 * 131 + id.length * 7);
    const h = bedOf(look);
    if (look.fill && !handful) into.add(new THREE.Mesh(fillGeo(look.fill.dome, look.fill.level), look.fill.wet ? wet(look.fill.c) : dry(look.fill.c, look.fill.dome)));
    // (a handful of a heap or a pool: a dollop of it, under a few of what's on it)
    if (look.fill && handful) {
      const blob = new THREE.Mesh(geo('blob', () => new THREE.SphereGeometry(0.04, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1).translate(0, FILL - 0.004, 0)), paint(look.fill.c));
      into.add(blob);
      if (inked) into.add(new THREE.Mesh(geo('blob-ink', () => outlineGeo(geo('blob', () => null), LINE * 1.6)), ink));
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
          if (inked && !THIN.has(maker)) {
            const out = kit.keep(new THREE.InstancedMesh(partInk(maker, slot), ink, mine.length));
            mine.forEach((m, i) => out.setMatrixAt(i, m));
            own.push(out);
            into.add(out);
          }
        });
      });
    });
  }

  // a bin: its walls and floor, what's in it, its tag
  function bin(id, n) {
    const g = new THREE.Group();
    g.userData.bin = id;
    const inner = new THREE.Group();
    g.add(inner);
    const block = new THREE.Mesh(rail, railSteel);
    block.receiveShadow = block.castShadow = true;
    g.add(block);
    const inside = new THREE.Mesh(pan, steel);
    inside.castShadow = inside.receiveShadow = true;
    inner.add(inside);
    if (inked) inner.add(new THREE.Mesh(panInk, ink));
    strew(inner, id, n);
    // its picture on a tag on its front: the blank tag at once (so its
    // material never changes once drawn), the picture painted into it as the
    // svg comes in, and asked for again if it doesn't
    const face = tagCanvas(128);
    const map = canvasTex(face);
    const mat = new THREE.SpriteMaterial({ map, transparent: true });
    own.push(mat, map);
    const tag = new THREE.Sprite(mat);
    tag.scale.setScalar(0.05);
    tag.position.set(0, H + 0.012, D / 2 + 0.011);
    tag.renderOrder = 2;
    g.add(tag);
    const colour = INGREDIENTS[id]?.colour ?? TOPPINGS[id]?.colour;
    const paint = (tries) =>
      paintTag(id, colour, face).then((drawn) => {
        if (!own.includes(mat)) return;
        if (drawn) map.needsUpdate = true;
        else if (tries > 0) setTimeout(() => paint(tries - 1), 400);
      });
    paint(3);
    // the tick it wears while it's on
    const tick = new THREE.Sprite(kit.get('mat:bin-tick', () => new THREE.SpriteMaterial({ map: canvasTex(tickCanvas()) })));
    tick.scale.setScalar(0.024);
    tick.position.set(0.022, H + 0.032, D / 2 + 0.013);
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
          lamp.intensity = 0;
          lamp.shadow.autoUpdate = false;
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
        // (the lamp over their middle, a little behind them: their shadows fall toward the cook)
        const mid = new THREE.Vector3();
        for (const b of bins) mid.add(b.group.position);
        mid.divideScalar(bins.length || 1);
        lamp.target.position.copy(mid);
        lamp.position.set(mid.x - u.x * LAMP.back, LAMP.high, mid.z - u.y * LAMP.back);
      }
      if (root.parent !== at.anchor) at.anchor.add(root);
      if (lamp.parent !== at.anchor) at.anchor.add(lamp, lamp.target);
      lamp.intensity = LAMP.power;
      lamp.shadow.autoUpdate = shadows;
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
