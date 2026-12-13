// The tiffin house's food as it is served, drawn in code at its real size
// (metres): the dosas folded each its own way (./dosasheet.js), the idlis,
// vadas, punugulu, bajjis and pooris (./pieces.js), the mounds of upma,
// pongal, curd rice, pulihora and biryani grain by grain, the curries beside
// their rice (./curries.js), the Andhra meals on a banana leaf, the sides in steel katoris (each its own colour, its seeds and
// leaves floating in it), and the coffee in its tumbler and davara and the
// Irani chai in its glass. A group's origin is the middle of what it stands
// on, y up; a dish lies at y = 0 on whatever it is put on.
//
// createFood() → {
//   dish(id, { count, brown }) → Group      (the food alone)
//   side(id) → Group                         (a filled katori; appadam bare)
//   serve('plate' | 'leaf' | 'tumbler') → Group  (an empty base)
//   served({ items: [{ dish, sides?, serve? }], drink }) → Group (a table's
//     order laid out round the origin, within 0.7 × 0.5 m; each thing you eat
//     tagged userData.eat = { dish | side, left })
//   bite(object, k = 0.25) → left           (eats k more of it)
//   fill(katori, amount)                     (a katori's level, 0–1.5)
//   top(base) → y of the base's top          release(group), dispose()
// }

import * as THREE from 'three';
import { BATTER_OF, makeDosa, makeUttapam } from './dosasheet';
import { createKit, crumb, discGeo, fbm, foodMat, metal, moundGeo, moundHeight, rng, shadows, sprinkle, tint, VESSELS, vesselGeo } from './foodkit';
import { CURRIES, makeCurry } from './curries';
import { piece } from './pieces';
import { SIDE_SPECS, drinkGeo, leafGeo, leafMat, sideTex } from './sides';

export const DISH_IDS = [
  'plain_dosa',
  'masala_dosa',
  'ghee_karam_dosa',
  'podi_dosa',
  'onion_rava_dosa',
  'pesarattu',
  'mla_pesarattu',
  'onion_uttapam',
  'idli',
  'medu_vada',
  'punugulu',
  'mirchi_bajji',
  'poori',
  'upma',
  'pongal',
  'andhra_meals',
  'curd_rice',
  'biryani',
  'tomato_pappu',
  'pulihora',
  'bendakaya_fry',
  'gutti_vankaya',
  'kodi_kura',
  'chepala_pulusu',
  'gongura_mutton',
  'royyala_iguru',
  'filter_coffee',
  'irani_chai',
];
export const SIDE_IDS = Object.keys(SIDE_SPECS);
export const DRINKS = ['filter_coffee', 'irani_chai'];

// how each dosa is made: its fold and what's on it
const DOSAS = {
  plain_dosa: { fold: 'roll', toppings: [] },
  ghee_karam_dosa: { fold: 'roll', toppings: ['ghee', 'karam'] },
  podi_dosa: { fold: 'triangle', toppings: ['ghee', 'podi'] },
  masala_dosa: { fold: 'halfFilled', toppings: ['masala'] },
  onion_rava_dosa: { fold: 'lacy', toppings: ['onion', 'chilli'] },
  pesarattu: { fold: 'half', toppings: ['onion', 'chilli'] },
  mla_pesarattu: { fold: 'halfFilled', toppings: ['upma', 'onion', 'chilli'] },
};

// each dish's base, and the sides it comes with when an order names none
export const BASE_OF = { andhra_meals: 'leaf', filter_coffee: 'tumbler', irani_chai: 'tumbler' };
const DEFAULT_SIDES = {
  andhra_meals: ['pappu', 'sambar', 'rasam', 'curd', 'gongura', 'avakaya', 'appadam'],
  biryani: ['salan', 'raita'],
  poori: ['aloo_curry'],
  idli: ['coconut_chutney', 'sambar'],
  medu_vada: ['coconut_chutney', 'sambar'],
  pesarattu: ['allam_chutney'],
  mla_pesarattu: ['allam_chutney'],
};
const DOSA_SIDES = ['coconut_chutney', 'sambar'];

const PIECES = { idli: 2, medu_vada: 2, punugulu: 8, mirchi_bajji: 3, poori: 2 };
// the dishes that leave the plate's back half free for katoris
const COMPACT = ['idli', 'medu_vada', 'punugulu', 'mirchi_bajji', 'upma', 'pongal', 'curd_rice', 'pulihora'];

export function createFood() {
  const kit = createKit();
  const eaters = new WeakMap(); // eatable group → (left) => void
  const levels = new WeakMap(); // katori → (amount) => void

  const tag = (g, kind, id, eat) => {
    g.userData.eat = { [kind]: id, left: 1 };
    eaters.set(g, eat);
    return g;
  };
  const centre = (inner) => {
    const b = new THREE.Box3().setFromObject(inner);
    const c = b.getCenter(new THREE.Vector3());
    inner.position.set(-c.x, -b.min.y, -c.z);
    return b.getSize(new THREE.Vector3());
  };

  // ── mounds ──
  const mound = (key, { rad, ht, lump = 0.003, seed = 1, base, vary = 0.06, rough = 0.7, gloss = 0, bump = 'soft', bumpRep = 6 }) => {
    const geo = kit.get(`geo:mound:${key}`, () => {
      const g = moundGeo(kit, rad, ht, lump, seed).clone();
      const col = new THREE.Color();
      const bc = typeof base === 'function' ? null : new THREE.Color(base);
      return tint(g, (x, y, z) => (bc ? col.copy(bc).offsetHSL(0, 0, fbm(x * 80, y * 80, z * 80, seed) * vary) : base(x, y, z, col)));
    });
    const tex = kit.get(`tex:mound:${bump}:${bumpRep}`, () => {
      const t = crumb(kit, bump).clone();
      t.repeat.set(bumpRep, bumpRep / 3);
      t.needsUpdate = true;
      return t;
    });
    const m = new THREE.Mesh(geo, foodMat(kit, `mound:${key}`, { vc: true, rough, gloss, bump: tex, bumpScale: 5 }));
    m.castShadow = m.receiveShadow = true;
    return m;
  };

  // ── the dishes ──
  const dosa = (id, o) => {
    const d = DOSAS[id];
    const made = makeDosa(kit, { batter: BATTER_OF[id], R: 0.21, brown: o.brown ?? 0.62, toppings: d.toppings, fold: d.fold, p: 1 });
    const g = new THREE.Group();
    const inner = new THREE.Group();
    inner.add(made.group);
    if (d.fold === 'roll' || d.fold === 'lacy') made.group.rotation.y = 0;
    if (d.fold === 'triangle') made.group.rotation.y = Math.PI * 0.75;
    g.add(inner);
    const size = centre(inner);
    g.userData.size = size;
    const roll = d.fold === 'roll' || d.fold === 'lacy';
    return tag(g, 'dish', id, (left) => {
      if (roll) {
        g.scale.set(Math.max(left, 0.001), 1, 1);
        g.children[0].position.x = inner.position.x;
        g.position.x = (g.userData.x0 ??= g.position.x) - ((1 - left) * size.x) / 2;
      } else g.scale.setScalar(0.35 + 0.65 * Math.sqrt(left));
      g.visible = left > 0;
    });
  };

  const pieces = (id, o) => {
    const n = o.count ?? PIECES[id];
    const g = new THREE.Group();
    const r = rng(n * 7 + id.length);
    const places = {
      idli: (i) => [((i % 2) - 0.5) * 0.072 * (n > 1 ? 1 : 0), 0, i > 1 ? -0.06 : 0.0, r() * 6, 0],
      medu_vada: (i) => [(i - (n - 1) / 2) * 0.08, i % 2 ? 0.006 : 0, (i % 2) * 0.02, r() * 6, i % 2 ? 0.12 : 0],
      punugulu: (i) => {
        if (i < 6) {
          const a = (i / 6) * Math.PI * 2;
          return [Math.cos(a) * 0.026, 0, Math.sin(a) * 0.026, r() * 6, 0];
        }
        return [(i - 6.5) * 0.024, 0.018, 0, r() * 6, 0.2];
      },
      mirchi_bajji: (i) => [0, 0, (i - (n - 1) / 2) * 0.042, 0.1 * (i - 1) + (r() - 0.5) * 0.1, 0],
      poori: (i) => [i * 0.07 - (n - 1) * 0.035, i * 0.012, i * 0.03, r() * 6, i ? -0.18 : 0],
    };
    const made = [];
    for (let i = 0; i < n; i++) {
      const p = piece(kit, id, { seed: i + 1, brown: o.brown ?? 0.62 });
      const [x, y, z, ry, tilt] = places[id](i);
      p.group.position.set(x, y, z);
      p.group.rotation.set(tilt, ry, tilt * 0.5);
      g.add(p.group);
      made.push(p.group);
    }
    const inner = new THREE.Group();
    inner.add(...g.children);
    g.add(inner);
    g.userData.size = centre(inner);
    return tag(g, 'dish', id, (left) => {
      const keep = left * n;
      made.forEach((m, i) => {
        // (the last ones go first; the one being eaten shrinks)
        const k = Math.min(1, Math.max(0, keep - i));
        m.visible = k > 0;
        m.scale.setScalar(k >= 1 ? 1 : 0.4 + 0.6 * k);
      });
    });
  };

  const riceGrains = (kind, n, rad, ht, lump, seed, colours) => {
    const h = moundHeight(rad, ht, lump, seed);
    const grains = sprinkle(kit, [[kind, n]], { rad: rad * 0.97, h, seed: seed + 3, tilt: 0.35 });
    if (colours) {
      const r = rng(seed + 5);
      const c = new THREE.Color();
      for (const m of grains.children) {
        for (let i = 0; i < m.count; i++) m.setColorAt(i, c.set(colours(r)));
        m.instanceColor.needsUpdate = true;
      }
    }
    return grains;
  };

  const heap = (id) => {
    const g = new THREE.Group();
    const add = (o) => (g.add(o), o);
    if (id === 'upma') {
      const [rad, ht] = [0.072, 0.048];
      add(mound('upma', { rad, ht, lump: 0.008, seed: 2, base: 0xe8cf8c, vary: 0.08, rough: 0.8, bumpRep: 10 }));
      add(sprinkle(kit, [['semolina', 1600]], { rad: rad * 0.98, h: moundHeight(rad, ht, 0.008, 2), seed: 22, tilt: 1 }));
      add(
        sprinkle(
          kit,
          [
            ['mustard', 70],
            ['curry', 5],
            ['chilliGreen', 10],
            ['carrot', 22],
            ['peas', 14],
            ['cashew', 6],
            ['chana', 18],
            ['coriander', 8],
          ],
          { rad: rad * 0.92, h: moundHeight(rad, ht, 0.008, 2), seed: 21, tilt: 0.8 },
        ),
      );
    }
    if (id === 'pongal') {
      const [rad, ht] = [0.07, 0.044];
      add(mound('pongal', { rad, ht, lump: 0.006, seed: 3, base: 0xe9d6a4, vary: 0.06, rough: 0.42, gloss: 0.5, bumpRep: 8 }));
      add(riceGrains('sona', 700, rad, ht, 0.006, 3, (r) => (r() < 0.7 ? 0xf3e8c8 : 0xe8cc70)));
      add(
        sprinkle(
          kit,
          [
            ['pepper', 34],
            ['cashew', 9],
            ['curry', 4],
            ['cumin', 40],
            ['chana', 6],
          ],
          { rad: rad * 0.9, h: moundHeight(rad, ht, 0.006, 3), seed: 31, tilt: 0.8 },
        ),
      );
      const ghee = new THREE.Mesh(discGeo(kit, 0.001, 0, 1), foodMat(kit, 'ghee', { color: 0xf2c84a, rough: 0.05, gloss: 1 }));
      ghee.scale.set(0.018, 1, 0.014);
      ghee.position.set(0.004, ht + 0.0004, -0.003);
      add(ghee);
    }
    if (id === 'curd_rice') {
      const [rad, ht] = [0.068, 0.042];
      add(mound('curd', { rad, ht, lump: 0.005, seed: 4, base: 0xeeebe0, vary: 0.03, rough: 0.38, gloss: 0.4, bumpRep: 8 }));
      add(riceGrains('sona', 1100, rad, ht, 0.005, 4));
      add(
        sprinkle(
          kit,
          [
            ['mustard', 46],
            ['curry', 4],
            ['chilliRed', 1],
            ['pomegranate', 18],
            ['grated', 14],
            ['coriander', 6],
            ['urad', 10],
          ],
          { rad: rad * 0.85, h: moundHeight(rad, ht, 0.005, 4), seed: 41, tilt: 0.8 },
        ),
      );
    }
    if (id === 'biryani') {
      const [rad, ht] = [0.1, 0.06];
      const sat = new THREE.Color(0xe8902a);
      const yel = new THREE.Color(0xf2d070);
      const wht = new THREE.Color(0xf6f0e0);
      add(
        mound('biryani', {
          rad,
          ht,
          lump: 0.006,
          seed: 5,
          rough: 0.6,
          bumpRep: 12,
          base: (x, y, z, c) => {
            const n = fbm(x * 30, y * 30, z * 30, 9);
            return c.copy(wht).lerp(n > 0.18 ? sat : yel, n > 0.18 ? 0.8 : Math.max(0, n + 0.1) * 1.4);
          },
        }),
      );
      add(riceGrains('rice', 2600, rad, ht, 0.006, 5, (r) => (r() < 0.62 ? 0xfaf6ea : r() < 0.55 ? 0xec8a22 : 0xf4d070)));
      // the chicken, in its red masala, half in the rice
      const chick = kit.get('geo:chicken', () => {
        const s = new THREE.SphereGeometry(0.02, 40, 28);
        s.scale(1.5, 0.72, 1);
        s.computeVertexNormals();
        const lumped = lumpy2(s);
        const c = new THREE.Color();
        return tint(lumped, (x, y, z) => c.set(0x6e2a10).offsetHSL(0, 0.05, fbm(x * 120, y * 120, z * 120, 4) * 0.12 - (fbm(x * 300, y * 300, z * 300, 2) > 0.25 ? 0.08 : 0)));
      });
      const cm = foodMat(kit, 'chicken', { vc: true, rough: 0.45, gloss: 0.5, bump: crumb(kit, 'crisp'), bumpScale: 1.5 });
      const h = moundHeight(rad, ht, 0.006, 5);
      [
        [0.03, -0.02, 0.4],
        [-0.035, 0.015, 2.1],
        [0.005, 0.045, 4],
      ].forEach(([x, z, ry]) => {
        const m = new THREE.Mesh(chick, cm);
        m.position.set(x, h(x, z) - 0.004, z);
        m.rotation.set(0.3, ry, 0.2);
        m.castShadow = true;
        add(m);
      });
      // half a boiled egg
      const egg = new THREE.Mesh(
        kit.get('geo:egg', () => new THREE.SphereGeometry(0.016, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1, 1.35)),
        foodMat(kit, 'egg', { color: 0xfbf8f0, rough: 0.35, gloss: 0.3 }),
      );
      const yolk = new THREE.Mesh(
        kit.get('geo:yolk', () => new THREE.CircleGeometry(0.0085, 24).rotateX(-Math.PI / 2).scale(1, 1, 1.2)),
        foodMat(kit, 'yolk', { color: 0xf0b020, rough: 0.6 }),
      );
      yolk.position.y = 0.0002;
      const eg = new THREE.Group();
      eg.add(egg, yolk);
      egg.rotation.x = Math.PI;
      eg.position.set(-0.045, h(-0.045, -0.035) + 0.006, -0.035);
      eg.rotation.set(-0.5, 0.6, 0.2);
      add(eg);
      add(
        sprinkle(
          kit,
          [
            ['birista', 150],
            ['mint', 14],
            ['coriander', 12],
            ['cashew', 4],
          ],
          { rad: rad * 0.85, h, seed: 51, tilt: 0.4 },
        ),
      );
    }
    if (id === 'pulihora') {
      const [rad, ht] = [0.068, 0.044];
      add(mound('pulihora', { rad, ht, lump: 0.005, seed: 8, base: 0xe2b448, vary: 0.06, rough: 0.5, gloss: 0.3, bumpRep: 8 }));
      add(riceGrains('sona', 1100, rad, ht, 0.005, 8, (r) => (r() < 0.6 ? 0xf0c850 : r() < 0.6 ? 0xe8b038 : 0xf6dc80)));
      add(
        sprinkle(
          kit,
          [
            ['peanut', 22],
            ['mustard', 50],
            ['curry', 7],
            ['chilliRed', 2],
            ['greenChilli', 2],
            ['chana', 16],
            ['urad', 12],
          ],
          { rad: rad * 0.88, h: moundHeight(rad, ht, 0.005, 8), seed: 81, tilt: 0.8 },
        ),
      );
    }
    if (CURRIES[id]) add(makeCurry(kit, id, { mound, riceGrains }));
    if (id === 'andhra_meals') {
      // the rice, ghee on it; a dry curry beside it
      const [rad, ht] = [0.075, 0.045];
      add(mound('meals', { rad, ht, lump: 0.004, seed: 6, base: 0xf8f5ec, vary: 0.02, rough: 0.55, bumpRep: 10 }));
      add(riceGrains('sona', 1900, rad, ht, 0.004, 6));
      const ghee = new THREE.Mesh(discGeo(kit, 0.0015, 0, 1), foodMat(kit, 'ghee', { color: 0xf2c84a, rough: 0.05, gloss: 1 }));
      ghee.scale.set(0.016, 1, 0.012);
      ghee.position.set(0.006, ht - 0.002, 0.004);
      add(ghee);
      const curry = new THREE.Group();
      curry.add(mound('beans', { rad: 0.035, ht: 0.018, lump: 0.004, seed: 7, base: 0x5a6a26, vary: 0.1, rough: 0.6, bump: 'crisp' }));
      curry.add(
        sprinkle(
          kit,
          [
            ['peas', 30],
            ['carrot', 16],
            ['urad', 20],
            ['mustard', 20],
            ['grated', 20],
          ],
          { rad: 0.032, h: moundHeight(0.035, 0.018, 0.004, 7), seed: 61, tilt: 1 },
        ),
      );
      curry.add(sprinkle(kit, [['grated', 30]], { rad: 0.03, h: moundHeight(0.035, 0.018, 0.004, 7), seed: 62, tilt: 1 }));
      curry.children.at(-1).children.forEach((m) => {
        for (let i = 0; i < m.count; i++) m.setColorAt(i, new THREE.Color(0xf4f0e2));
        m.instanceColor.needsUpdate = true;
      });
      curry.position.set(0.115, 0, 0.0);
      add(curry);
    }
    return g;
  };

  // a second, finer lumping for meat
  const lumpy2 = (g) => {
    const p = g.attributes.position;
    const n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      const d = fbm(x * 60, y * 60, z * 60, 3, 3) * 0.008;
      p.setXYZ(i, x + n.getX(i) * d, y + n.getY(i) * d, z + n.getZ(i) * d);
    }
    g.computeVertexNormals();
    return g;
  };

  const mounded = (id) => {
    const g = new THREE.Group();
    const inner = heap(id);
    g.add(inner);
    if (id !== 'andhra_meals') g.userData.size = centre(inner);
    else g.userData.size = new THREE.Box3().setFromObject(inner).getSize(new THREE.Vector3());
    return tag(g, 'dish', id, (left) => {
      g.scale.set(0.3 + 0.7 * Math.cbrt(left), 0.15 + 0.85 * left, 0.3 + 0.7 * Math.cbrt(left));
      g.visible = left > 0;
    });
  };

  // ── drinks ──
  const drink = (id) => {
    const g = new THREE.Group();
    const steel = metal(kit, 'steel');
    let liquid;
    let froth;
    let V;
    let lift = 0;
    if (id === 'filter_coffee') {
      g.add(new THREE.Mesh(vesselGeo(kit, 'davara'), steel));
      const t = new THREE.Group();
      t.add(new THREE.Mesh(vesselGeo(kit, 'tumbler'), steel));
      t.position.y = VESSELS.davara.floor;
      lift = VESSELS.davara.floor;
      g.add(t);
      V = VESSELS.tumbler;
      liquid = new THREE.Mesh(discGeo(kit), foodMat(kit, 'coffee', { color: 0xa8703e, rough: 0.2 }));
      froth = new THREE.Mesh(drinkGeo(kit, 'froth'), foodMat(kit, 'froth', { map: sideTex(kit, 'froth'), bump: sideTex(kit, 'froth'), bumpScale: 2, rough: 0.85 }));
      t.add(liquid, froth);
    } else {
      // a saucer, the glass, two Osmania biscuits
      g.add(new THREE.Mesh(drinkGeo(kit, 'saucer'), metal(kit, 'china')));
      const cup = new THREE.Group();
      cup.position.set(-0.012, 0.006, 0);
      lift = 0.006;
      const glass = new THREE.Mesh(vesselGeo(kit, 'glass'), metal(kit, 'glass'));
      glass.renderOrder = 2;
      V = VESSELS.glass;
      liquid = new THREE.Mesh(discGeo(kit, 0, 0.0004, 2), foodMat(kit, 'chai', { map: sideTex(kit, 'chai'), rough: 0.3 }));
      froth = new THREE.Mesh(drinkGeo(kit, 'chaiBody'), foodMat(kit, 'chaiBody', { color: 0xc4874e, rough: 0.3 }));
      cup.add(froth, liquid, glass);
      g.add(cup);
      const bis = drinkGeo(kit, 'biscuit');
      const bm = foodMat(kit, 'biscuit', { map: sideTex(kit, 'biscuit'), bump: sideTex(kit, 'biscuit'), bumpScale: 2, rough: 0.55 });
      [
        [0.045, 0.006, 0.02, 0.1],
        [0.04, 0.013, -0.018, -0.25],
      ].forEach(([x, y, z, rz]) => {
        const b = new THREE.Mesh(bis, bm);
        b.position.set(x, y, z);
        b.rotation.set(0.05, 0.4, rz);
        g.add(b);
      });
    }
    const full = id === 'filter_coffee' ? 0.8 : 0.86;
    const level = (left) => {
      const y = V.floor + (V.rim - V.floor) * full * Math.max(0.02, left);
      const r = V.inner(y);
      liquid.position.y = y;
      liquid.scale.set(r, 1, r);
      liquid.visible = left > 0;
      if (id === 'filter_coffee') {
        froth.position.y = y;
        froth.scale.set(r, 0.4 + 0.6 * left, r);
        froth.visible = left > 0.08;
      } else froth.scale.set(1, y / V.rim, 1); // (the chai's body, seen through the glass)
    };
    level(1);
    shadows(g);
    g.userData.size = new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3());
    g.userData.lift = lift;
    return tag(g, 'dish', id, level);
  };

  // ── the sides ──
  const side = (id) => {
    const spec = SIDE_SPECS[id];
    if (!spec) throw new Error(`no side ${id}`);
    if (id === 'appadam') {
      const p = piece(kit, 'appadam', { seed: 2 });
      const g = new THREE.Group();
      g.add(p.group);
      g.userData.size = new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3());
      return tag(g, 'side', id, (left) => {
        g.scale.setScalar(0.3 + 0.7 * Math.sqrt(left));
        g.visible = left > 0;
      });
    }
    const V = VESSELS.katori;
    const g = new THREE.Group();
    const bowl = new THREE.Mesh(vesselGeo(kit, 'katori'), metal(kit, 'steel'));
    bowl.castShadow = bowl.receiveShadow = true;
    g.add(bowl);
    const fillG = new THREE.Group();
    const surf = new THREE.Mesh(
      discGeo(kit, spec.dome ?? 0, spec.lump ?? 0, 3),
      foodMat(kit, `side:${id}`, { map: sideTex(kit, id), bump: sideTex(kit, id), bumpScale: spec.dome ? 1.5 : 0.4, rough: spec.rough ?? 0.5, gloss: spec.gloss ?? 0 }),
    );
    surf.receiveShadow = true;
    fillG.add(surf);
    const rFull = V.inner(V.floor + (V.rim - V.floor) * 0.72);
    const dome = spec.dome ?? 0;
    const bits = spec.bits?.length ? sprinkle(kit, spec.bits, { rad: rFull * 0.82, h: (x, z) => dome * (1 - (x * x + z * z) / (rFull * rFull)), seed: id.length * 13, tilt: 0.5 }) : null;
    if (bits) fillG.add(bits);
    if (id === 'podi_ghee') {
      const ghee = new THREE.Mesh(discGeo(kit, 0.0012, 0, 1), foodMat(kit, 'ghee', { color: 0xf2c84a, rough: 0.05, gloss: 1 }));
      ghee.scale.set(0.012, 1, 0.012);
      ghee.position.y = dome - 0.001;
      fillG.add(ghee);
    }
    g.add(fillG);
    const set = (amount) => {
      const a = Math.max(0, Math.min(1.5, amount));
      const y = V.floor + (V.rim - V.floor) * Math.min(0.98, 0.72 * a);
      const r = V.inner(Math.min(y, V.rim - 0.001));
      fillG.position.y = y;
      surf.scale.set(r, a > 1.3 ? 1 + (a - 1.3) * 2 : 1, r);
      fillG.visible = a > 0.01;
      if (bits) {
        const k = r / rFull;
        for (const m of bits.children) {
          const dm = new THREE.Object3D();
          m.userData.base.forEach((it, i) => {
            dm.position.set(it.p[0] * k, it.p[1], it.p[2] * k);
            dm.rotation.set(...it.r);
            dm.scale.set(...it.s);
            dm.updateMatrix();
            m.setMatrixAt(i, dm.matrix);
          });
          m.instanceMatrix.needsUpdate = true;
          m.computeBoundingSphere();
        }
      }
    };
    set(1);
    levels.set(g, set);
    g.userData.size = new THREE.Vector3(0.083, 0.038, 0.083);
    return tag(g, 'side', id, (left) => set(left));
  };

  // ── the bases ──
  const serve = (base) => {
    const g = new THREE.Group();
    if (base === 'plate') g.add(new THREE.Mesh(vesselGeo(kit, 'plate', 96), metal(kit, 'steel')));
    else if (base === 'leaf') {
      const m = new THREE.Mesh(leafGeo(kit), leafMat(kit));
      g.add(m);
    } else if (base === 'tumbler') {
      g.add(new THREE.Mesh(vesselGeo(kit, 'davara'), metal(kit, 'steel')));
      const t = new THREE.Mesh(vesselGeo(kit, 'tumbler'), metal(kit, 'steel'));
      t.position.y = VESSELS.davara.floor;
      g.add(t);
    } else throw new Error(`no base ${base}`);
    shadows(g);
    g.userData.base = base;
    return g;
  };
  const top = (base) => (base === 'plate' ? VESSELS.plate.floor : base === 'leaf' ? 0.0018 : VESSELS.davara.floor);

  const dish = (id, o = {}) => {
    if (DOSAS[id]) return dosa(id, o);
    if (id === 'onion_uttapam') {
      const u = makeUttapam(kit, { brown: o.brown ?? 0.62, toppings: ['onion', 'tomato', 'chilli'] });
      kit.keep(u);
      const g = new THREE.Group();
      g.add(u.group);
      g.userData.size = new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3());
      return tag(g, 'dish', id, (left) => {
        g.scale.setScalar(0.35 + 0.65 * Math.sqrt(left));
        g.visible = left > 0;
      });
    }
    if (PIECES[id]) return pieces(id, o);
    if (['upma', 'pongal', 'curd_rice', 'biryani', 'andhra_meals', 'pulihora'].includes(id) || CURRIES[id]) return mounded(id);
    if (DRINKS.includes(id)) return drink(id);
    throw new Error(`no dish ${id}`);
  };

  // ── an order on the table ──
  // a unit: { group, w, d } — the base with its dish and its sides, centred
  const unitFor = (item) => {
    const id = item.dish;
    const g = new THREE.Group();
    if (DRINKS.includes(id)) {
      g.add(dish(id));
      return { group: g, w: 0.12, d: 0.12 };
    }
    const base = item.serve ?? BASE_OF[id] ?? 'plate';
    g.add(serve(base));
    const food = dish(id, item);
    // (a dosa is wider than the plate: crisp, it rests on the rim)
    food.position.y = DOSAS[id] && base === 'plate' ? VESSELS.plate.pts[6][1] : top(base);
    const sides = item.sides ?? DEFAULT_SIDES[id] ?? (DOSAS[id] || id === 'onion_uttapam' ? DOSA_SIDES : []);
    const ks = sides.map((s) => side(s));
    let w = 0.29;
    let d = 0.29;
    if (base === 'leaf') {
      [w, d] = [0.58, 0.38];
      food.position.z = 0.04;
      let k = 0;
      ks.forEach((s, i) => {
        if (sides[i] === 'appadam') {
          s.position.set(-0.19, top(base) + 0.002, 0.05);
          s.rotation.set(0.04, 0, -0.05);
        } else {
          const row = k < 5 ? 0 : 1;
          const col = row ? k - 5 : k;
          s.position.set(row ? 0.215 : -0.19 + col * 0.093, top(base), row ? -0.02 + 0 : -0.115);
          k += 1;
        }
        g.add(s);
      });
    } else {
      // up to two katoris on the plate's back where the dish leaves room, the rest beside it
      const roll = DOSAS[id] && (DOSAS[id].fold === 'roll' || DOSAS[id].fold === 'lacy');
      const room = roll || COMPACT.includes(id);
      food.position.z = ks.length && room ? 0.035 : 0;
      if (roll) food.rotation.y = 0.12;
      ks.forEach((s, i) => {
        if (!room && food.userData.size.x > 0.3) {
          // (a dosa wider than the plate: the katoris go behind it)
          s.position.set(-0.046 * (ks.length - 1) + i * 0.092, 0, -0.185);
          d = 0.39;
          food.position.z = 0.03;
        } else if (!room) {
          s.position.set(0.19, 0, -0.092 + i * 0.092);
          w = 0.37;
        } else if (i < 2) {
          const a = ks.length === 1 ? -Math.PI / 2 : -Math.PI / 2 + (i ? 0.62 : -0.62);
          s.position.set(Math.cos(a) * 0.088, top(base), Math.sin(a) * 0.088);
        } else {
          s.position.set(0.19, 0, -0.09 + (i - 2) * 0.092);
          w = 0.37;
        }
        g.add(s);
      });
      if (sides.includes('appadam')) w = 0.37;
    }
    g.add(food);
    return { group: g, w, d };
  };

  const served = (order = {}) => {
    const units = (order.items ?? []).map(unitFor);
    if (order.drink) units.push(unitFor({ dish: order.drink }));
    const out = new THREE.Group();
    // rows across the table, 0.7 m wide at most, the diner at +z
    const rows = [[]];
    let rw = 0;
    for (const u of units) {
      if (rw + u.w > 0.72 && rows.at(-1).length) {
        rows.push([]);
        rw = 0;
      }
      rows.at(-1).push(u);
      rw += u.w + 0.015;
    }
    const depth = rows.map((r) => Math.max(...r.map((u) => u.d), 0));
    let z = -(depth.reduce((a, b) => a + b, 0) + (rows.length - 1) * 0.01) / 2;
    rows.forEach((row, j) => {
      const width = row.reduce((a, u) => a + u.w, 0) + (row.length - 1) * 0.015;
      let x = -width / 2;
      for (const u of row) {
        u.group.position.set(x + u.w / 2 - (u.w > 0.3 && u.w < 0.4 ? 0.04 : 0), 0, z + depth[j] / 2 + (u.d < depth[j] ? (depth[j] - u.d) / 2 : 0));
        out.add(u.group);
        x += u.w + 0.015;
      }
      z += depth[j] + 0.01;
    });
    return out;
  };

  const bite = (obj, k = 0.25) => {
    let o = obj;
    while (o && !o.userData?.eat) o = o.parent;
    if (!o) return 0;
    const e = o.userData.eat;
    e.left = Math.max(0, Math.round((e.left - k) * 1000) / 1000);
    eaters.get(o)?.(e.left);
    return e.left;
  };

  const fill = (katori, amount) => levels.get(katori)?.(amount);

  const release = (group) => group.traverse((m) => m.isInstancedMesh && kit.release(m));

  return { dish, side, serve, served, bite, fill, top, release, kit, dispose: () => kit.dispose() };
}
