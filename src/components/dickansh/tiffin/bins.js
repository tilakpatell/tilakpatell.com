// What a station's cook works with, set out on its worktop in 3D, as a
// counter-service cooking game has its bins: when a step's choices are
// things to cook with (./cues.js onShelf: the stove's ingredients, the
// tawa's toppings), a steel katori of each stands in an arc round the
// front of the pan, filled with the thing itself (a heap of mustard seeds,
// rice, chopped onion or tomato, curry leaves, a pool of oil or ghee, the
// chicken in pieces; ./potstuff.js and ./foodkit.js BITS, what the pot
// shows when it goes in), its number on a tag for the keys. Clicked (or
// tapped), it hops, and the step takes it (./run.js). A topping that's on
// stands on a green ring.
//
// createBins(food) → { show(at | null), update(dt), pick(ray) → id | null, hop(id), dispose() }
//   at: { kind, anchor (the station's worktop, ./house.js anchors), controls }

import * as THREE from 'three';
import { STUFF } from './potstuff';
import { BITS, foodMat, metal, moundGeo, moundHeight, rng, sprinkle, vesselGeo } from './foodkit';
import { STATIONS } from './plan';
import { onShelf } from './cues';
import { INGREDIENTS } from './stations/stove';

const SCALE = 1.5; // a katori at one and a half times its size (0.125 m across), to be read from the cook's eye
const RIM = 0.038; // the katori's lip, over its foot (./foodkit.js VESSELS)
const IN = 0.036; // its inside's radius, near the top
const ARC = 0.42; // metres out from the work's middle toward the cook
const SPREAD = (55 * Math.PI) / 180; // the arc's ends, either side of straight ahead
const LEFT = 0.07; // metres the arc sits to the cook's left, clear of the HUD's tickets down the right

// the tawa's toppings, as bits (an ingredient's own are ./potstuff.js's)
const TOP_LOOKS = {
  ghee: { c: 0xf2c84a, wet: 1 },
  karam: { c: 0xb8261a, bits: [['karamFlake', 1]] },
  podi: { c: 0x93522a, bits: [['podiFlake', 1]] },
  onion: { c: 0xe8c7d8, bits: [['onion', 1]] },
  chilli: { c: 0xd8c08a, bits: [['chilliGreen', 1], ['greenChilli', 1]] },
  coriander: { c: 0x3f7d28, bits: [['coriander', 1]] },
  masala: { c: 0xf0c23a, bits: [['potato', 1], ['mustard', 1], ['curry', 1]] },
  upma: { c: 0xf0dca0, bits: [['semolina', 1], ['curry', 1], ['cashew', 1]] },
  cheese: { c: 0xffd84d },
};
const LIQUID = new Set(['curd', 'tamarind', 'saffron_milk', 'milk', 'water', 'oil', 'ghee']);

// how something looks in its katori: { c, wet, bits, chunks }
function lookOf(id) {
  const top = TOP_LOOKS[id];
  if (top) return top;
  const s = STUFF[id] ?? {};
  const first = s.bits?.[0] && BITS[s.bits[0][0]];
  const c = s.chicken ? 0xa8401c : (s.c ?? first?.c[0] ?? INGREDIENTS[id]?.colour ?? 0xcccccc);
  return { c, wet: s.wet || LIQUID.has(id), bits: s.bits, chunks: s.chunks ?? (s.chicken ? 0xc0562a : null), k: s.k };
}

// as many of a bit as cover a katori's heap, by its size
const countOf = (name) => {
  const [l, , w] = BITS[name].size;
  return Math.max(5, Math.min(150, Math.round(0.0022 / (l * w))));
};

// a number's tag, the HUD's: cream, outlined, the number in chocolate
function tagTexture(kit, n) {
  return kit.get(`tex:bin-tag:${n}`, () => {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = '#fff8e7';
    g.strokeStyle = '#3b1d10';
    g.lineWidth = 6;
    g.beginPath();
    g.arc(32, 32, 26, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = '#3b1d10';
    g.font = '800 34px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(n), 32, 34);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
}

export function createBins(food) {
  const kit = food.kit;
  const root = new THREE.Group();
  root.name = 'tiffin-bins';
  let key = null;
  let bins = []; // { id, group, ring, hop }
  const own = []; // (what each set made for itself: instanced bits, chunks' meshes, tags' materials)

  const clear = () => {
    for (const b of bins) b.group.removeFromParent();
    for (const x of own) kit.release(x);
    own.length = 0;
    bins = [];
  };

  // one katori, filled
  function bin(id, n) {
    const g = new THREE.Group();
    g.userData.bin = id;
    const inner = new THREE.Group();
    inner.scale.setScalar(SCALE);
    g.add(inner);
    const cup = new THREE.Mesh(vesselGeo(kit, 'katori', 48), metal(kit, 'steel'));
    cup.castShadow = true;
    inner.add(cup);
    const look = lookOf(id);
    const r = rng(id.length * 97 + id.charCodeAt(0));
    if (look.wet) {
      // a pool, filled near the lip, glossy
      const pool = new THREE.Mesh(moundGeo(kit, IN, 0.0015, 0, 1), foodMat(kit, `bin:${id}`, { color: look.c, rough: 0.12, gloss: 0.9 }));
      pool.position.y = RIM - 0.008;
      inner.add(pool);
    } else {
      // a heap over the lip, the thing's colour, and its bits over it
      const ht = look.chunks ? 0.008 : 0.016;
      const heap = new THREE.Mesh(moundGeo(kit, IN, ht, 0.002, 3), foodMat(kit, `bin:${id}`, { color: look.c, rough: 0.85 }));
      heap.position.y = RIM - 0.01;
      inner.add(heap);
      const h = moundHeight(IN, ht, 0.002, 3);
      if (look.bits?.length) {
        const what = look.bits.map(([name]) => [name, Math.ceil(countOf(name) / look.bits.length)]);
        const bits = sprinkle(kit, what, { rad: IN * 0.86, h, seed: n + 11 });
        bits.position.y = RIM - 0.01;
        bits.traverse((m) => m.isInstancedMesh && own.push(m));
        inner.add(bits);
      }
      if (look.chunks) {
        const chunk = foodMat(kit, `bin:${id}:chunk`, { color: look.chunks, rough: 0.55, gloss: 0.3 });
        const geo = kit.get('geo:bin-chunk', () => new THREE.IcosahedronGeometry(1, 2));
        const k = look.k ?? [1, 1, 1];
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2 + r();
          const d = i ? IN * 0.55 : 0;
          const m = new THREE.Mesh(geo, chunk);
          m.scale.set(0.011 * k[0] * (0.8 + r() * 0.4), 0.008 * k[1] * (0.8 + r() * 0.4), 0.011 * k[2] * (0.8 + r() * 0.4));
          m.position.set(Math.cos(a) * d, RIM - 0.002 + h(Math.cos(a) * d, Math.sin(a) * d), Math.sin(a) * d);
          m.rotation.set(r() * 3, r() * 3, r() * 3);
          m.castShadow = true;
          inner.add(m);
        }
      }
    }
    // its number, on a tag at its front, for the keys
    if (n <= 9) {
      const mat = new THREE.SpriteMaterial({ map: tagTexture(kit, n), depthTest: true });
      own.push(mat);
      const tag = new THREE.Sprite(mat);
      tag.scale.setScalar(0.034);
      tag.position.set(0, 0.075, 0);
      g.add(tag);
    }
    // the ring it stands on while it's picked
    const ring = new THREE.Mesh(
      kit.get('geo:bin-ring', () => new THREE.RingGeometry(0.068, 0.082, 40).rotateX(-Math.PI / 2)),
      kit.get('mat:bin-ring', () => new THREE.MeshBasicMaterial({ color: 0x3aa845, toneMapped: false })),
    );
    ring.position.y = 0.002;
    ring.visible = false;
    g.add(ring);
    return { id, group: g, ring, inner, hop: 0 };
  }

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
        const s = STATIONS[at.kind];
        // toward the cook (u) and to their right (l), from the work's middle
        const cx = (s.box[0] + s.box[1]) / 2;
        const cz = (s.box[2] + s.box[3]) / 2;
        const u = new THREE.Vector2(s.stand[0] - cx, s.stand[1] - cz).normalize();
        const l = new THREE.Vector2(u.y, -u.x);
        const n = c.options.length;
        const spread = Math.min(SPREAD, ((n - 1) * 0.26) / 2);
        c.options.forEach((o, i) => {
          const b = bin(o.id, i + 1);
          const a = n > 1 ? -spread + (2 * spread * i) / (n - 1) : 0;
          const along = Math.cos(a) * ARC;
          const side = Math.sin(a) * ARC - LEFT;
          b.group.position.set(u.x * along + l.x * side, 0, u.y * along + l.y * side);
          root.add(b.group);
          bins.push(b);
        });
      }
      if (root.parent !== at.anchor) at.anchor.add(root);
      const on = new Set(c.type === 'tap' ? (c.picked ?? []) : []);
      for (const b of bins) b.ring.visible = on.has(b.id);
    },
    hop(id) {
      const b = bins.find((x) => x.id === id);
      if (b) b.hop = 1;
    },
    update(dt) {
      for (const b of bins) {
        if (b.hop <= 0) continue;
        b.hop = Math.max(0, b.hop - dt * 3);
        b.inner.position.y = Math.sin(b.hop * Math.PI) * 0.05;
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
    dispose() {
      clear();
      root.removeFromParent();
    },
  };
  return api;
}
