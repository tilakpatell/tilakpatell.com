// What a crash leaves in the air, for crash.js and its node twin (crashNodes.js): the smoke and
// dust it throws up, lit by the star it's under, and its sparks drawn as streaks that fall back
// to the ground and skip off it. None of it is a shader, as crashBits.js's isn't: each side hands
// in its own material, so the two draw the same.
//
// Why smoke, and why not added light: the fireball and its dust were drawn as light added over
// the scene, and light added only brightens. Sixteen puffs of it over the bloom turned a crash
// into a peach white-out with nothing in it to read: no shape, no up, no side to the sun. Smoke
// takes light away behind it as it gives its own: it's laid over the scene by its alpha (an
// over, not an add), dark soot rising in a column from the fireball, its sun side lit and its
// far side in shade, its foot lit orange by the fire under it while that burns; the dust thrown
// across the ground round it in the body's own colour, lit the same way; and the bigger bits of
// hull trailing smoke that's born burning. A puff's alpha is its own: the quad's mesh carries a
// colour with an alpha for each instance (a geometry `color` of four, instanced), which both
// renderers' basic materials multiply in. The puffs are drawn far to near, sorted each frame,
// so the near ones lie over the far.
//
// Why streaks: a spark drawn as a round dot reads as a blur. Drawn as the line it moves along in
// a sixteenth of a second, bright at its head and dim at its tail, it reads as hot metal flying.
// On ground, it falls back toward the body as it flies and skips off the ground, losing most of
// its speed; out in space it flies straight on.
//
// createSmoke(mesh) → { emit(o), trail(o), step(dt, faceQ, eye) → busy, shift(d), clear(), light(o), live() }
//   mesh: an InstancedMesh of a unit quad whose geometry carries smokeColours(n) as `color`
//   emit({ point, normal, scale, ground, gas, colour, soot }): the column (or, off the ground, a
//     ball of it), and on ground the dust across it in `colour` (a gas giant's: its cloud, no soot)
//   trail({ point, size }): one burning puff, from a ring of its own (a piece of hull's trail)
//   light({ dir, colour, ambient }): what lights it: dir toward the light, in the mesh's space;
//     colour and ambient as a lit surface's radiance per unit albedo (the light's colour × its
//     intensity / π, as three's Lambert has it)
// smokeColours(n) → the instanced colour attribute (rgba) for createSmoke's mesh
// createStreaks(geometry, object) → { emit({ point, normal, ground, sun }), step(dt) → busy, shift(d), clear() }
//   geometry: streakGeometry(n)'s, drawn by `object` as LineSegments (two points a spark), its colours added
// fallOn(p, v, ground, dt): one step of a thing thrown up off the ground ({ at, n }): falling back
//   and skipping off it (the sparks', and crashBits.js's plates')
// createTrails(plates, smoke) → { start(on), step(dt) }: the hull's burning bits trailing smoke (TRAIL)
// smokeAlpha(t, age, most) and wrapLight(cos) are the curves (proofs/Proofs/CrashSmoke.lean)

import * as THREE from 'three';

export const SMOKE = Object.freeze({
  column: 14, // soot rising from the fireball (off the ground: a ball of it)
  dust: 18, // thrown across the ground round it, in the body's colour
  trail: 30, // the hull's burning bits' trails, a ring of them
  least: 0.5, // radius: a hit smaller than this throws up no smoke (a laser's spark off a hull)
  soot: 1.6, // the column's size against the fireball's: it towers over where it burned
  wide: 1.3, // the dust's
  fadeIn: 0.12, // seconds a puff takes to thicken
});
export const SMOKE_COUNT = SMOKE.column + SMOKE.dust + SMOKE.trail;

export const STREAK = Object.freeze({
  blur: 1 / 16, // seconds of a spark's flight its line is
  fall: 3, // map units a second², toward the body, on ground
  skip: 0.35, // of its speed into the ground it keeps coming back off it
  slide: 0.6, // of its speed along the ground it keeps as it skips
  tail: 0.22, // its tail's brightness against its head's
});

// a puff's alpha `age` seconds into a life of `t` (0 … 1 of it): in over SMOKE.fadeIn, out as
// the square of what's left past a third of it; never above `most`, never below 0
export function smokeAlpha(t, age, most) {
  if (!(t < 1) || !(age > 0)) return 0;
  const inK = Math.min(1, age / SMOKE.fadeIn);
  const left = Math.min(1, (1 - t) / (2 / 3));
  return most * inK * left * left;
}

// a cloud's light: wrapped round its far side (light scatters into a puff from all round it), so
// the lit side is the whole of it and the far side not quite none. cos: its side's cosine to the light
export function wrapLight(cos) {
  const w = 0.5 + 0.5 * Math.max(-1, Math.min(1, cos));
  return w * w;
}

const rand = (a, b) => a + Math.random() * (b - a);
const randomDir = (v) => v.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize();

const SOOT = new THREE.Color(0.16, 0.14, 0.12);
const ASH = new THREE.Color(0.2, 0.19, 0.18); // a trail's, lighter: thinner smoke
const DUST = new THREE.Color(0.62, 0.55, 0.48); // a body with no colour of its own
const EMBER = new THREE.Color(2.4, 0.85, 0.22); // the fire's light on the smoke over it
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const m4 = new THREE.Matrix4();
const qs = new THREE.Quaternion();
const qz = new THREE.Quaternion();
const s3 = new THREE.Vector3();
const zAxis = new THREE.Vector3(0, 0, 1);
const side = new THREE.Vector3();
const tan = new THREE.Vector3();
const col = new THREE.Color();

export function smokeColours(n = SMOKE_COUNT) {
  return new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
}

export function createSmoke(mesh) {
  const n = mesh.count;
  const colours = mesh.geometry.attributes.color;
  const puffs = Array.from({ length: n }, (_, i) => ({
    kind: i < SMOKE.column ? 'soot' : i < SMOKE.column + SMOKE.dust ? 'dust' : 'trail',
    live: false,
    p: new THREE.Vector3(),
    v: new THREE.Vector3(),
    o: new THREE.Vector3(), // its cloud's middle, where it was thrown from
    up: new THREE.Vector3(0, 1, 0), // out of the ground (off it, the way it was thrown)
    albedo: new THREE.Color(),
    age: 0,
    max: 1,
    s0: 0,
    s1: 1,
    spin: 0,
    turn: 0,
    most: 1,
    h: 0, // how high in the column (0 … 1): the fire lights its foot
    glow: 0, // how much the fire lights it at first
  }));
  const order = new Int32Array(n);
  const depth = new Float32Array(n);
  const lit = { dir: new THREE.Vector3(0, 1, 0), colour: new THREE.Color(0.75, 0.72, 0.68), ambient: new THREE.Color(0.06, 0.06, 0.07) };
  let nextTrail = 0;
  for (let i = 0; i < n; i++) mesh.setMatrixAt(i, ZERO);

  const arm = (pf, { point, up, age, max, s0, s1, most, albedo, glow, h = 0 }) => {
    pf.live = true;
    pf.age = age;
    pf.max = max;
    pf.s0 = s0;
    pf.s1 = s1;
    pf.most = most;
    pf.glow = glow;
    pf.h = h;
    pf.o.copy(point);
    pf.up.copy(up);
    pf.albedo.copy(albedo);
    pf.spin = rand(0, Math.PI * 2);
    pf.turn = rand(-0.5, 0.5);
  };

  const emit = ({ point, normal, scale: fireScale = 1, ground = true, gas = false, colour = null, soot = true }) => {
    const tint = colour ? col.copy(colour) : col.copy(DUST);
    let scale = fireScale * SMOKE.soot;
    if (soot && !gas) {
      for (let i = 0; i < SMOKE.column; i++) {
        const pf = puffs[i];
        const h = i / (SMOKE.column - 1);
        if (ground) {
          // up out of the fireball as it cools, the later ones higher and wider (a mushroom's cap)
          randomDir(tan).addScaledVector(normal, -tan.dot(normal)).normalize();
          arm(pf, { point, up: normal, age: -rand(0.05, 0.25) - h * 0.45, max: rand(2.6, 3.6), s0: scale * rand(0.3, 0.45), s1: scale * (0.9 + h * 0.9) * rand(0.85, 1.15), most: 0.9, albedo: SOOT, glow: 1, h });
          pf.p.copy(point).addScaledVector(normal, scale * 0.35);
          pf.v.copy(normal).multiplyScalar(scale * (0.55 + h * 1.5)).addScaledVector(tan, scale * rand(0.08, 0.3) * (0.4 + h));
        } else {
          // a ball of it, out every way
          arm(pf, { point, up: randomDir(side), age: -rand(0.04, 0.2), max: rand(1.8, 2.8), s0: scale * rand(0.25, 0.4), s1: scale * rand(1, 1.6), most: 0.8, albedo: SOOT, glow: 0.8, h: 0.3 });
          pf.p.copy(point);
          pf.v.copy(pf.up).multiplyScalar(scale * rand(0.3, 0.9));
        }
      }
    }
    scale = fireScale * SMOKE.wide;
    if (ground) {
      for (let i = SMOKE.column; i < SMOKE.column + SMOKE.dust; i++) {
        const pf = puffs[i];
        // (a curtain: up along the normal, and out across the ground round it; a giant's, higher and wider)
        const big = gas ? 1.5 : 1;
        randomDir(tan).addScaledVector(normal, -tan.dot(normal)).normalize();
        arm(pf, { point, up: normal, age: -rand(0.05, 0.3), max: rand(2.2, 3.6), s0: scale * big * rand(0.25, 0.45), s1: scale * big * rand(1.1, 2), most: gas ? 0.7 : 0.8, albedo: tint, glow: 0.3 });
        pf.p.copy(point).addScaledVector(normal, scale * 0.25).addScaledVector(tan, scale * rand(0, 0.25));
        pf.v
          .copy(normal)
          .multiplyScalar(scale * big * rand(0.15, 0.7))
          .addScaledVector(tan, scale * big * rand(0.5, 1.6));
      }
    }
    mesh.visible = true;
  };

  // one puff of a burning bit's trail: born hot, cooling to a thin ash grey, hanging where it was left
  const trail = ({ point, size = 0.1 }) => {
    const pf = puffs[SMOKE.column + SMOKE.dust + nextTrail];
    nextTrail = (nextTrail + 1) % SMOKE.trail;
    arm(pf, { point, up: lit.dir, age: 0, max: rand(0.5, 0.8), s0: size * 0.5, s1: size * rand(1.6, 2.4), most: 0.6, albedo: ASH, glow: 1 });
    pf.p.copy(point);
    pf.v.set(0, 0, 0);
    mesh.visible = true;
  };

  // eye: the camera, in the mesh's space (null: drawn in their own order)
  const step = (dt, faceQ, eye = null) => {
    if (!mesh.visible) return false;
    let live = 0;
    for (let i = 0; i < n; i++) {
      const pf = puffs[i];
      if (!pf.live) continue;
      pf.age += dt;
      if (pf.age >= pf.max) {
        pf.live = false;
        continue;
      }
      if (pf.age >= 0) {
        pf.v.multiplyScalar(Math.exp(-dt * (pf.kind === 'dust' ? 1.1 : 0.9)));
        pf.p.addScaledVector(pf.v, dt);
        // (soot is hot: it goes on rising off the ground a little after it's slowed)
        if (pf.kind === 'soot') pf.p.addScaledVector(pf.up, pf.s1 * 0.12 * dt);
        pf.spin += pf.turn * dt;
      }
      order[live] = i;
      depth[i] = eye ? pf.p.distanceToSquared(eye) : -i;
      live += 1;
    }
    // far to near (a few dozen at most: an insertion sort, made nothing new)
    for (let a = 1; a < live; a++) {
      const k = order[a];
      let b = a - 1;
      while (b >= 0 && depth[order[b]] < depth[k]) {
        order[b + 1] = order[b];
        b -= 1;
      }
      order[b + 1] = k;
    }
    for (let j = 0; j < live; j++) {
      const pf = puffs[order[j]];
      if (pf.age < 0) {
        mesh.setMatrixAt(j, ZERO);
        colours.setXYZW(j, 0, 0, 0, 0);
        continue;
      }
      const t = pf.age / pf.max;
      const grow = 1 - Math.exp(-pf.age * (pf.kind === 'trail' ? 4 : 1.4));
      qs.copy(faceQ).multiply(qz.setFromAxisAngle(zAxis, pf.spin));
      mesh.setMatrixAt(j, m4.compose(pf.p, qs, s3.setScalar(pf.s0 + (pf.s1 - pf.s0) * grow)));
      // its side to the light: out from its cloud's middle, leaning up out of the ground
      side.copy(pf.p).sub(pf.o).addScaledVector(pf.up, pf.s1 * 0.5);
      const cos = side.lengthSq() > 1e-12 ? side.normalize().dot(lit.dir) : pf.up.dot(lit.dir);
      const w = wrapLight(cos);
      // the fire under it: its foot lit while it burns, a trail's whole puff while it's young
      const fire = pf.glow * (pf.kind === 'trail' ? Math.exp(-pf.age * 7) : Math.exp(-pf.age * 2.6) * (1 - pf.h * 0.8));
      col.setRGB(
        pf.albedo.r * (lit.ambient.r + lit.colour.r * w) + EMBER.r * fire,
        pf.albedo.g * (lit.ambient.g + lit.colour.g * w) + EMBER.g * fire,
        pf.albedo.b * (lit.ambient.b + lit.colour.b * w) + EMBER.b * fire,
      );
      colours.setXYZW(j, col.r, col.g, col.b, smokeAlpha(t, pf.age, pf.most));
    }
    mesh.count = live;
    mesh.instanceMatrix.needsUpdate = true;
    colours.needsUpdate = true;
    mesh.visible = live > 0;
    return live > 0;
  };

  const shift = (d) => {
    for (const pf of puffs)
      if (pf.live) {
        pf.p.add(d);
        pf.o.add(d);
      }
  };
  const clear = () => {
    for (const pf of puffs) pf.live = false;
    mesh.visible = false;
  };
  const light = ({ dir = null, colour = null, ambient = null } = {}) => {
    if (dir) lit.dir.copy(dir).normalize();
    if (colour) lit.colour.copy(colour);
    if (ambient) lit.ambient.copy(ambient);
  };
  return { emit, trail, step, shift, clear, light, live: () => puffs.filter((p) => p.live).length };
}

// the bigger bits of hull trail smoke while they burn: a puff from one of the first few in turn
// every `every` seconds, while it's younger than `burn`, its size `size` times the plate's
export const TRAIL = Object.freeze({ pieces: 5, every: 0.02, burn: 1.1, size: 4 });

// plates: crashBits.js's createPlates (its piece(i)); smoke: createSmoke's
export function createTrails(plates, smoke) {
  let clock = 0;
  let next = 0;
  let on = false;
  return {
    start(yes) {
      on = yes;
      clock = 0;
      next = 0;
    },
    step(dt) {
      if (!on) return;
      clock += dt;
      while (clock >= TRAIL.every) {
        clock -= TRAIL.every;
        const pl = plates.piece(next % TRAIL.pieces);
        next += 1;
        if (pl && pl.life < TRAIL.burn) smoke.trail({ point: pl.p, size: pl.size * TRAIL.size });
      }
    },
  };
}

export function streakGeometry(n) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage));
  return g;
}

// one step of something thrown up off the ground: pulled back toward the body (the ground's
// plane at `at`, `n` out of it: near where it hit, the body's curve is nothing), and into the
// ground, back off it, most of its speed into it lost and some of it along it
const off = new THREE.Vector3();
export function fallOn(p, v, ground, dt) {
  v.addScaledVector(ground.n, -STREAK.fall * dt);
  p.addScaledVector(v, dt);
  const below = off.copy(p).sub(ground.at).dot(ground.n);
  const into = v.dot(ground.n);
  if (below < 0 && into < 0) {
    p.addScaledVector(ground.n, -below);
    v.addScaledVector(ground.n, -into).multiplyScalar(STREAK.slide).addScaledVector(ground.n, -into * STREAK.skip);
  }
}

export function createStreaks(geometry, object) {
  const pos = geometry.attributes.position;
  const colours = geometry.attributes.color;
  const n = pos.count / 2;
  const sparks = Array.from({ length: n }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, max: 1, heat: 1 }));
  const ground = { on: false, at: new THREE.Vector3(), n: new THREE.Vector3(0, 1, 0) };

  // mostly outward, fanned (crash.js's sparks, as they were thrown)
  const emit = ({ point, normal, ground: on = false, sun = false }) => {
    ground.on = on && !sun;
    ground.at.copy(point);
    ground.n.copy(normal);
    for (const sp of sparks) {
      randomDir(sp.v).addScaledVector(normal, 1.3).normalize().multiplyScalar(rand(1.2, sun ? 5 : 3.6));
      sp.life = 0;
      sp.max = rand(0.5, 1.4);
      sp.heat = rand(0.6, 1.4);
      sp.p.copy(point);
    }
    object.visible = true;
  };

  const step = (dt) => {
    if (!object.visible) return false;
    let any = false;
    for (let i = 0; i < n; i++) {
      const sp = sparks[i];
      sp.life += dt;
      const k = Math.max(0, 1 - sp.life / sp.max);
      if (k > 0) any = true;
      sp.v.multiplyScalar(Math.exp(-dt * 1.6));
      if (ground.on) fallOn(sp.p, sp.v, ground, dt);
      else sp.p.addScaledVector(sp.v, dt);
      const h = k * k * sp.heat;
      // its head where it is, its tail where it was a blur's time ago
      pos.setXYZ(i * 2, sp.p.x, sp.p.y, sp.p.z);
      pos.setXYZ(i * 2 + 1, sp.p.x - sp.v.x * STREAK.blur, sp.p.y - sp.v.y * STREAK.blur, sp.p.z - sp.v.z * STREAK.blur);
      const r = 5 * h;
      const g = 2.4 * h * k;
      const b = 0.7 * h * k * k;
      colours.setXYZ(i * 2, r, g, b);
      colours.setXYZ(i * 2 + 1, r * STREAK.tail, g * STREAK.tail, b * STREAK.tail);
    }
    pos.needsUpdate = true;
    colours.needsUpdate = true;
    object.visible = any;
    return any;
  };
  const shift = (d) => {
    for (const sp of sparks) sp.p.add(d);
    ground.at.add(d);
  };
  const clear = () => {
    for (const sp of sparks) sp.life = sp.max;
    object.visible = false;
  };
  return { emit, step, shift, clear };
}
